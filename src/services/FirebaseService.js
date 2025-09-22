// src/services/FirebaseService.js - Enhanced with Subject Assignment Support (Fixed)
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

  // Students Management - Enhanced with Subject Assignments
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
        // Ensure all students have subjects array
        const normalizedStudents = students.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
        // Save locally for offline access
        await AsyncStorage.setItem(
          "students",
          JSON.stringify(normalizedStudents)
        );
        return normalizedStudents;
      }

      // Try to get from local storage if Firebase fails
      const localStudents = await AsyncStorage.getItem("students");
      if (localStudents) {
        const students = JSON.parse(localStudents);
        // Ensure all students have subjects array
        return students.map((student) => ({
          ...student,
          subjects: student.subjects || [],
        }));
      }
      return [];
    } catch (error) {
      console.error("Error getting students:", error);
      // Fallback to local storage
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
      console.error("Error getting students for subject:", error);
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
      console.error("Error getting subjects for student:", error);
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
      console.error("Error updating student subjects:", error);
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
      console.error("Error bulk assigning students to subject:", error);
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
      console.error("Error removing students from subject:", error);
      return { success: false, error };
    }
  }

  // Attendance Management - Enhanced to work with subject-student assignments
  async saveAttendance(attendanceData) {
    try {
      const { date, subjectId } = attendanceData;

      // Validate that students in attendance are actually enrolled in the subject
      const enrolledStudents = await this.getStudentsForSubject(subjectId);
      const enrolledStudentIds = enrolledStudents.map((s) => s.id);

      // Filter attendance to only include enrolled students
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
      logs.push(filteredAttendanceData);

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
      // Ensure all students have subjects array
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
      console.error("Error getting enrollment stats:", error);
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
      console.error("Error getting student enrollment stats:", error);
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
        console.log("Migrating students to new format...");
        await this.syncStudents(migratedStudents);
        return { success: true, migrated: true };
      }

      return { success: true, migrated: false };
    } catch (error) {
      console.error("Error migrating students:", error);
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
        console.log("Cleaning up orphaned enrollments...");
        await this.syncStudents(cleanedStudents);
        return { success: true, cleaned: true };
      }

      return { success: true, cleaned: false };
    } catch (error) {
      console.error("Error cleaning up enrollments:", error);
      return { success: false, error };
    }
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
        const studentData = JSON.parse(students);
        // Ensure all students have subjects array during sync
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

      // Run migration and cleanup
      await this.migrateStudentsToNewFormat();
      await this.cleanupOrphanedEnrollments();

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
      console.error("Error getting valid students for attendance:", error);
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
      console.error("Error exporting complete data:", error);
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
      const validStudentIds = students.map((s) => s.id);

      // Check for orphaned student enrollments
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
      console.error("Error validating data integrity:", error);
      return { success: false, error: error.message };
    }
  }
}

export default new FirebaseService();
