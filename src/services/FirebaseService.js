// src/services/FirebaseService.js - Production Ready (No Console Logs)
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
      await AsyncStorage.setItem("subjects", JSON.stringify(subjects));
      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }

  async getSubjects() {
    try {
      const subjectsRef = ref(database, "subjects");
      const snapshot = await get(subjectsRef);

      if (snapshot.exists()) {
        const subjects = snapshot.val();
        await AsyncStorage.setItem("subjects", JSON.stringify(subjects));
        return subjects;
      }

      const localSubjects = await AsyncStorage.getItem("subjects");
      return localSubjects ? JSON.parse(localSubjects) : [];
    } catch (error) {
      const localSubjects = await AsyncStorage.getItem("subjects");
      return localSubjects ? JSON.parse(localSubjects) : [];
    }
  }

  // Students Management - Enhanced with Subject Assignments
  async syncStudents(students) {
    try {
      const studentsRef = ref(database, "students");
      await set(studentsRef, students);
      await AsyncStorage.setItem("students", JSON.stringify(students));
      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }

  async getStudents() {
    try {
      const studentsRef = ref(database, "students");
      const snapshot = await get(studentsRef);

      if (snapshot.exists()) {
        const students = snapshot.val();
        const normalizedStudents = students.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
        await AsyncStorage.setItem(
          "students",
          JSON.stringify(normalizedStudents)
        );
        return normalizedStudents;
      }

      const localStudents = await AsyncStorage.getItem("students");
      if (localStudents) {
        const students = JSON.parse(localStudents);
        return students.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
      }
      return [];
    } catch (error) {
      const localStudents = await AsyncStorage.getItem("students");
      if (localStudents) {
        const students = JSON.parse(localStudents);
        return students.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
      }
      return [];
    }
  }

  // Get students enrolled in a specific subject
  async getStudentsForSubject(subjectId) {
    try {
      const students = await this.getStudents();
      return students.filter(
        (student) => student.subjects && student.subjects.includes(subjectId)
      );
    } catch (error) {
      return [];
    }
  }

  // Get subjects for a specific student
  async getSubjectsForStudent(studentId) {
    try {
      const [students, subjects] = await Promise.all([
        this.getStudents(),
        this.getSubjects(),
      ]);

      const student = students.find((s) => s.id === studentId);
      if (!student || !student.subjects) return [];

      return subjects.filter((subject) =>
        student.subjects.includes(subject.id)
      );
    } catch (error) {
      return [];
    }
  }

  // Update student's subject assignments
  async updateStudentSubjects(studentId, subjectIds) {
    try {
      const students = await this.getStudents();
      const updatedStudents = students.map((student) =>
        student.id === studentId
          ? {
              ...student,
              subjects: subjectIds,
              updatedAt: new Date().toISOString(),
            }
          : student
      );

      return await this.syncStudents(updatedStudents);
    } catch (error) {
      return { success: false, error };
    }
  }

  // Bulk assign students to a subject
  async bulkAssignStudentsToSubject(studentIds, subjectId) {
    try {
      const students = await this.getStudents();
      const updatedStudents = students.map((student) => {
        if (studentIds.includes(student.id)) {
          const currentSubjects = student.subjects || [];
          if (!currentSubjects.includes(subjectId)) {
            return {
              ...student,
              subjects: [...currentSubjects, subjectId],
              updatedAt: new Date().toISOString(),
            };
          }
        }
        return student;
      });

      return await this.syncStudents(updatedStudents);
    } catch (error) {
      return { success: false, error };
    }
  }

  // Remove students from a subject
  async removeStudentsFromSubject(studentIds, subjectId) {
    try {
      const students = await this.getStudents();
      const updatedStudents = students.map((student) => {
        if (studentIds.includes(student.id)) {
          const currentSubjects = student.subjects || [];
          return {
            ...student,
            subjects: currentSubjects.filter((id) => id !== subjectId),
            updatedAt: new Date().toISOString(),
          };
        }
        return student;
      });

      return await this.syncStudents(updatedStudents);
    } catch (error) {
      return { success: false, error };
    }
  }

  // Attendance Management - Enhanced to work with subject-student assignments
  async saveAttendance(attendanceData) {
    try {
      const { date, subjectId } = attendanceData;

      const enrolledStudents = await this.getStudentsForSubject(subjectId);
      const enrolledStudentIds = enrolledStudents.map((s) => s.id);

      const validAttendance = {};
      Object.entries(attendanceData.attendance).forEach(
        ([studentId, attendance]) => {
          if (enrolledStudentIds.includes(studentId)) {
            validAttendance[studentId] = attendance;
          }
        }
      );

      const filteredAttendanceData = {
        ...attendanceData,
        attendance: validAttendance,
        enrolledStudents: enrolledStudents.length,
        syncedAt: new Date().toISOString(),
      };

      const attendanceRef = ref(database, `attendance/${date}/${subjectId}`);
      await set(attendanceRef, filteredAttendanceData);

      const logsRef = ref(database, "attendanceLogs");
      const snapshot = await get(logsRef);
      let logs = [];

      if (snapshot.exists()) {
        logs = snapshot.val() || [];
      }

      logs = logs.filter(
        (log) => !(log.date === date && log.subjectId === subjectId)
      );
      logs.push(filteredAttendanceData);

      await set(logsRef, logs);
      await AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));

      return { success: true };
    } catch (error) {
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
        const localLogs = await AsyncStorage.getItem("attendanceLogs");
        logs = localLogs ? JSON.parse(localLogs) : [];
      }

      if (facultyCode) {
        logs = logs.filter((log) => log.faculty === facultyCode);
      }

      await AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));
      return logs;
    } catch (error) {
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
      return {};
    }
  }

  // Real-time listeners
  subscribeToSubjects(callback) {
    const subjectsRef = ref(database, "subjects");
    const unsubscribe = onValue(subjectsRef, (snapshot) => {
      const subjects = snapshot.val() || [];
      AsyncStorage.setItem("subjects", JSON.stringify(subjects));
      callback(subjects);
    });

    return unsubscribe;
  }

  subscribeToStudents(callback) {
    const studentsRef = ref(database, "students");
    const unsubscribe = onValue(studentsRef, (snapshot) => {
      const students = snapshot.val() || [];
      const normalizedStudents = students.map((student) => ({
        ...student,
        subjects: student.subjects || [],
      }));
      AsyncStorage.setItem("students", JSON.stringify(normalizedStudents));
      callback(normalizedStudents);
    });

    return unsubscribe;
  }

  subscribeToAttendanceLogs(callback) {
    const logsRef = ref(database, "attendanceLogs");
    const unsubscribe = onValue(logsRef, (snapshot) => {
      const logs = snapshot.val() || [];
      AsyncStorage.setItem("attendanceLogs", JSON.stringify(logs));
      callback(logs);
    });

    return unsubscribe;
  }

  // Subscribe to students for a specific subject
  subscribeToSubjectStudents(subjectId, callback) {
    const studentsRef = ref(database, "students");
    const unsubscribe = onValue(studentsRef, (snapshot) => {
      const allStudents = snapshot.val() || [];
      const subjectStudents = allStudents.filter(
        (student) => student.subjects && student.subjects.includes(subjectId)
      );
      callback(subjectStudents);
    });

    return unsubscribe;
  }

  // Data Analytics and Reports
  async getSubjectEnrollmentStats() {
    try {
      const [students, subjects] = await Promise.all([
        this.getStudents(),
        this.getSubjects(),
      ]);

      const stats = subjects.map((subject) => {
        const enrolledCount = students.filter(
          (student) => student.subjects && student.subjects.includes(subject.id)
        ).length;

        return {
          subjectId: subject.id,
          subjectName: subject.name,
          faculty: subject.faculty,
          enrolledStudents: enrolledCount,
          totalStudents: students.length,
          enrollmentPercentage:
            students.length > 0
              ? Math.round((enrolledCount / students.length) * 100)
              : 0,
        };
      });

      return stats;
    } catch (error) {
      return [];
    }
  }

  async getStudentEnrollmentStats() {
    try {
      const [students, subjects] = await Promise.all([
        this.getStudents(),
        this.getSubjects(),
      ]);

      const stats = students.map((student) => {
        const enrolledSubjects = subjects.filter(
          (subject) => student.subjects && student.subjects.includes(subject.id)
        );

        return {
          studentId: student.id,
          studentName: student.name,
          rollNumber: student.rollNumber,
          className: student.className,
          enrolledSubjects: enrolledSubjects.length,
          totalSubjects: subjects.length,
          enrollmentPercentage:
            subjects.length > 0
              ? Math.round((enrolledSubjects.length / subjects.length) * 100)
              : 0,
          subjects: enrolledSubjects,
        };
      });

      return stats.sort((a, b) => b.enrolledSubjects - a.enrolledSubjects);
    } catch (error) {
      return [];
    }
  }

  // Migration helper for existing data
  async migrateStudentsToNewFormat() {
    try {
      const students = await this.getStudents();
      let migrationNeeded = false;

      const migratedStudents = students.map((student) => {
        if (!student.subjects) {
          migrationNeeded = true;
          return {
            ...student,
            subjects: [],
            migratedAt: new Date().toISOString(),
          };
        }
        return student;
      });

      if (migrationNeeded) {
        await this.syncStudents(migratedStudents);
        return { success: true, migrated: true };
      }

      return { success: true, migrated: false };
    } catch (error) {
      return { success: false, error };
    }
  }

  // Cleanup operations
  async cleanupOrphanedEnrollments() {
    try {
      const [students, subjects] = await Promise.all([
        this.getStudents(),
        this.getSubjects(),
      ]);

      const validSubjectIds = subjects.map((s) => s.id);
      let cleanupNeeded = false;

      const cleanedStudents = students.map((student) => {
        if (student.subjects && student.subjects.length > 0) {
          const validSubjects = student.subjects.filter((subjectId) =>
            validSubjectIds.includes(subjectId)
          );

          if (validSubjects.length !== student.subjects.length) {
            cleanupNeeded = true;
            return {
              ...student,
              subjects: validSubjects,
              cleanedAt: new Date().toISOString(),
            };
          }
        }
        return student;
      });

      if (cleanupNeeded) {
        await this.syncStudents(cleanedStudents);
        return { success: true, cleaned: true };
      }

      return { success: true, cleaned: false };
    } catch (error) {
      return { success: false, error };
    }
  }

  // Sync pending offline data
  async syncPendingData() {
    try {
      const subjects = await AsyncStorage.getItem("subjects");
      const students = await AsyncStorage.getItem("students");
      const logs = await AsyncStorage.getItem("attendanceLogs");

      const promises = [];

      if (subjects) {
        promises.push(this.syncSubjects(JSON.parse(subjects)));
      }

      if (students) {
        const studentData = JSON.parse(students);
        const normalizedStudents = studentData.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
        promises.push(this.syncStudents(normalizedStudents));
      }

      if (logs) {
        const logsRef = ref(database, "attendanceLogs");
        promises.push(set(logsRef, JSON.parse(logs)));
      }

      await Promise.all(promises);
      await this.migrateStudentsToNewFormat();
      await this.cleanupOrphanedEnrollments();

      return { success: true };
    } catch (error) {
      return { success: false, error };
    }
  }

  // Check Firebase connection - Silent operation
  async checkConnection() {
    try {
      const subjectsRef = ref(database, "subjects");
      const snapshot = await get(subjectsRef);

      if (snapshot.exists() && snapshot.val()) {
        return true;
      }

      const studentsRef = ref(database, "students");
      const studentsSnapshot = await get(studentsRef);

      if (studentsSnapshot.exists() && studentsSnapshot.val()) {
        return true;
      }
    } catch (readError) {
      // Silent failure
    }

    try {
      const connectedRef = ref(database, ".info/connected");
      const connectedSnapshot = await get(connectedRef);
      const isConnected = connectedSnapshot.val() === true;

      if (isConnected) {
        return true;
      }
    } catch (infoError) {
      // Silent failure
    }

    try {
      const testRef = ref(database, "connectionTest");
      await set(testRef, {
        timestamp: new Date().toISOString(),
        test: true,
      });

      const testSnapshot = await get(testRef);
      if (testSnapshot.exists()) {
        await set(testRef, null);
        return true;
      }
    } catch (writeError) {
      // Silent failure
    }

    return false;
  }

  // Alternative simple connection check
  async checkConnectionSimple() {
    try {
      const subjectsRef = ref(database, "subjects");
      await get(subjectsRef);
      return true;
    } catch (error) {
      return false;
    }
  }

  // Force online check
  async forceOnlineCheck() {
    try {
      const promises = [
        get(ref(database, "subjects")),
        get(ref(database, "students")),
      ];

      const results = await Promise.allSettled(promises);
      const successCount = results.filter(
        (r) => r.status === "fulfilled"
      ).length;

      return successCount > 0;
    } catch (error) {
      return false;
    }
  }

  // Utility methods for attendance with subject enrollment validation
  async getValidStudentsForAttendance(subjectId) {
    try {
      const enrolledStudents = await this.getStudentsForSubject(subjectId);
      return enrolledStudents.map((student) => ({
        id: student.id,
        name: student.name,
        rollNumber: student.rollNumber,
        className: student.className,
        email: student.email,
      }));
    } catch (error) {
      return [];
    }
  }

  // Export data with relationships
  async exportCompleteData() {
    try {
      const [subjects, students, logs] = await Promise.all([
        this.getSubjects(),
        this.getStudents(),
        this.getAttendanceLogs(),
      ]);

      const enrollmentStats = await this.getSubjectEnrollmentStats();
      const studentStats = await this.getStudentEnrollmentStats();

      return {
        subjects,
        students,
        attendanceLogs: logs,
        enrollmentStats,
        studentStats,
        exportDate: new Date().toISOString(),
        appVersion: "2.0 Firebase Enhanced",
        source: "Firebase Cloud with Subject Assignments",
        metadata: {
          totalSubjects: subjects.length,
          totalStudents: students.length,
          totalLogs: logs.length,
          totalEnrollments: students.reduce(
            (sum, s) => sum + (s.subjects?.length || 0),
            0
          ),
        },
      };
    } catch (error) {
      return null;
    }
  }

  // Data validation
  async validateDataIntegrity() {
    try {
      const [subjects, students, logs] = await Promise.all([
        this.getSubjects(),
        this.getStudents(),
        this.getAttendanceLogs(),
      ]);

      const issues = [];
      const validSubjectIds = subjects.map((s) => s.id);

      students.forEach((student) => {
        if (student.subjects) {
          const invalidSubjects = student.subjects.filter(
            (subjectId) => !validSubjectIds.includes(subjectId)
          );
          if (invalidSubjects.length > 0) {
            issues.push({
              type: "orphaned_enrollment",
              studentId: student.id,
              studentName: student.name,
              invalidSubjects,
            });
          }
        }
      });

      return {
        success: true,
        isValid: issues.length === 0,
        issues,
        summary: {
          totalIssues: issues.length,
          orphanedEnrollments: issues.filter(
            (i) => i.type === "orphaned_enrollment"
          ).length,
        },
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}

export default new FirebaseService();
