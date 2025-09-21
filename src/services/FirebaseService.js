// src/services/FirebaseService.js
import {
  ref,
  set,
  get,
  push,
  update,
  remove,
  onValue,
  off,
} from "firebase/database";
import { database } from "../config/firebase";
import AsyncStorage from "@react-native-async-storage/async-storage";

class FirebaseService {
  // Subjects Management
  async syncSubjects(subjects) {
    try {
      const subjectsRef = ref(database, "subjects");
      await set(subjectsRef, subjects);
      // Also save locally for offline access
      await AsyncStorage.setItem("subjects", JSON.stringify(subjects));
      return { success: true };
    } catch (error) {
      console.error("Error syncing subjects:", error);
      return { success: false, error };
    }
  }

  async getSubjects() {
    try {
      const subjectsRef = ref(database, "subjects");
      const snapshot = await get(subjectsRef);

      if (snapshot.exists()) {
        const subjects = snapshot.val();
        // Save locally for offline access
        await AsyncStorage.setItem("subjects", JSON.stringify(subjects));
        return subjects;
      }

      // Try to get from local storage if Firebase fails
      const localSubjects = await AsyncStorage.getItem("subjects");
      return localSubjects ? JSON.parse(localSubjects) : [];
    } catch (error) {
      console.error("Error getting subjects:", error);
      // Fallback to local storage
      const localSubjects = await AsyncStorage.getItem("subjects");
      return localSubjects ? JSON.parse(localSubjects) : [];
    }
  }

  // Students Management
  async syncStudents(students) {
    try {
      const studentsRef = ref(database, "students");
      await set(studentsRef, students);
      // Also save locally for offline access
      await AsyncStorage.setItem("students", JSON.stringify(students));
      return { success: true };
    } catch (error) {
      console.error("Error syncing students:", error);
      return { success: false, error };
    }
  }

  async getStudents() {
    try {
      const studentsRef = ref(database, "students");
      const snapshot = await get(studentsRef);

      if (snapshot.exists()) {
        const students = snapshot.val();
        // Save locally for offline access
        await AsyncStorage.setItem("students", JSON.stringify(students));
        return students;
      }

      // Try to get from local storage if Firebase fails
      const localStudents = await AsyncStorage.getItem("students");
      return localStudents ? JSON.parse(localStudents) : [];
    } catch (error) {
      console.error("Error getting students:", error);
      // Fallback to local storage
      const localStudents = await AsyncStorage.getItem("students");
      return localStudents ? JSON.parse(localStudents) : [];
    }
  }

  // Attendance Management
  async saveAttendance(attendanceData) {
    try {
      const { date, subjectId } = attendanceData;
      const attendanceRef = ref(database, `attendance/${date}/${subjectId}`);

      await set(attendanceRef, {
        ...attendanceData,
        syncedAt: new Date().toISOString(),
      });

      // Also save to attendance logs
      const logsRef = ref(database, "attendanceLogs");
      const snapshot = await get(logsRef);
      let logs = [];

      if (snapshot.exists()) {
        logs = snapshot.val() || [];
      }

      // Remove existing log for same date and subject
      logs = logs.filter(
        (log) => !(log.date === date && log.subjectId === subjectId)
      );
      logs.push(attendanceData);

      await set(logsRef, logs);

      // Save locally for offline access
      await AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));

      return { success: true };
    } catch (error) {
      console.error("Error saving attendance:", error);

      // Save locally if Firebase fails
      try {
        const localLogs = await AsyncStorage.getItem("attendanceLogs");
        let logs = localLogs ? JSON.parse(localLogs) : [];
        logs = logs.filter(
          (log) =>
            !(
              log.date === attendanceData.date &&
              log.subjectId === attendanceData.subjectId
            )
        );
        logs.push(attendanceData);
        await AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));
        await AsyncStorage.setItem(
          `attendance_${attendanceData.subjectId}_${attendanceData.date}`,
          JSON.stringify(attendanceData)
        );
        return { success: true, offline: true };
      } catch (localError) {
        return { success: false, error: localError };
      }
    }
  }

  async getAttendanceLogs(facultyCode = null) {
    try {
      const logsRef = ref(database, "attendanceLogs");
      const snapshot = await get(logsRef);

      let logs = [];
      if (snapshot.exists()) {
        logs = snapshot.val() || [];
      } else {
        // Try local storage
        const localLogs = await AsyncStorage.getItem("attendanceLogs");
        logs = localLogs ? JSON.parse(localLogs) : [];
      }

      // Filter by faculty if specified
      if (facultyCode) {
        logs = logs.filter((log) => log.faculty === facultyCode);
      }

      // Save locally
      await AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));

      return logs;
    } catch (error) {
      console.error("Error getting attendance logs:", error);
      // Fallback to local storage
      const localLogs = await AsyncStorage.getItem("attendanceLogs");
      let logs = localLogs ? JSON.parse(localLogs) : [];

      if (facultyCode) {
        logs = logs.filter((log) => log.faculty === facultyCode);
      }

      return logs;
    }
  }

  async getAttendanceForDate(date) {
    try {
      const attendanceRef = ref(database, `attendance/${date}`);
      const snapshot = await get(attendanceRef);

      if (snapshot.exists()) {
        return snapshot.val();
      }

      return {};
    } catch (error) {
      console.error("Error getting attendance for date:", error);
      return {};
    }
  }

  // Real-time listeners
  subscribeToSubjects(callback) {
    const subjectsRef = ref(database, "subjects");
    onValue(subjectsRef, (snapshot) => {
      const subjects = snapshot.val() || [];
      AsyncStorage.setItem("subjects", JSON.stringify(subjects));
      callback(subjects);
    });

    return () => off(subjectsRef);
  }

  subscribeToStudents(callback) {
    const studentsRef = ref(database, "students");
    onValue(studentsRef, (snapshot) => {
      const students = snapshot.val() || [];
      AsyncStorage.setItem("students", JSON.stringify(students));
      callback(students);
    });

    return () => off(studentsRef);
  }

  subscribeToAttendanceLogs(callback) {
    const logsRef = ref(database, "attendanceLogs");
    onValue(logsRef, (snapshot) => {
      const logs = snapshot.val() || [];
      AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));
      callback(logs);
    });

    return () => off(logsRef);
  }

  // Sync pending offline data
  async syncPendingData() {
    try {
      // This would sync any pending data that was saved offline
      // For now, we'll just ensure local data is synced
      const subjects = await AsyncStorage.getItem("subjects");
      const students = await AsyncStorage.getItem("students");
      const logs = await AsyncStorage.getItem("attendanceLogs");

      const promises = [];

      if (subjects) {
        promises.push(this.syncSubjects(JSON.parse(subjects)));
      }

      if (students) {
        promises.push(this.syncStudents(JSON.parse(students)));
      }

      if (logs) {
        const logsRef = ref(database, "attendanceLogs");
        promises.push(set(logsRef, JSON.parse(logs)));
      }

      await Promise.all(promises);

      return { success: true };
    } catch (error) {
      console.error("Error syncing pending data:", error);
      return { success: false, error };
    }
  }

  // Check Firebase connection
  async checkConnection() {
    try {
      const connectedRef = ref(database, ".info/connected");
      const snapshot = await get(connectedRef);
      return snapshot.val() === true;
    } catch (error) {
      return false;
    }
  }
}

export default new FirebaseService();
