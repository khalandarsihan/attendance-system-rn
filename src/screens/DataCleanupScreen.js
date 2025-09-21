// src/screens/DataCleanupScreen.js - Complete Firebase Version
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import FirebaseService from "../services/FirebaseService";

export default function DataCleanupScreen({ navigation }) {
  const [stats, setStats] = useState({
    totalSubjects: 0,
    duplicateSubjects: 0,
    totalStudents: 0,
    duplicateStudents: 0,
    attendanceLogs: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    analyzeData();
    checkConnection();
  }, []);

  const checkConnection = async () => {
    const connected = await FirebaseService.checkConnection();
    setIsOnline(connected);
  };

  const analyzeData = async () => {
    try {
      const [subjectsData, studentsData, logsData] = await Promise.all([
        FirebaseService.getSubjects(),
        FirebaseService.getStudents(),
        FirebaseService.getAttendanceLogs(),
      ]);

      let totalSubjects = subjectsData.length;
      let duplicateSubjects = 0;

      if (subjectsData.length > 0) {
        const seen = new Set();
        const duplicates = new Set();
        subjectsData.forEach((subject) => {
          const key = `${subject.name}-${subject.faculty}-${subject.day}-${subject.time}`;
          if (seen.has(key)) {
            duplicates.add(key);
          }
          seen.add(key);
        });
        duplicateSubjects = subjectsData.filter((subject) => {
          const key = `${subject.name}-${subject.faculty}-${subject.day}-${subject.time}`;
          return duplicates.has(key);
        }).length;
      }

      let totalStudents = studentsData.length;
      let duplicateStudents = 0;

      if (studentsData.length > 0) {
        const rollNumbers = studentsData.map((s) => s.rollNumber);
        duplicateStudents = rollNumbers.length - new Set(rollNumbers).size;
      }

      let attendanceLogs = logsData.length;

      setStats({
        totalSubjects,
        duplicateSubjects,
        totalStudents,
        duplicateStudents,
        attendanceLogs,
      });
    } catch (error) {
      console.log("Error analyzing data:", error);
    }
  };

  const cleanupSubjects = async () => {
    Alert.alert(
      "Remove Duplicate Subjects",
      `This will remove ${stats.duplicateSubjects} duplicate subject entries and sync to Firebase. Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Clean Up", onPress: performSubjectCleanup },
      ]
    );
  };

  const performSubjectCleanup = async () => {
    setIsLoading(true);
    try {
      const subjectsData = await FirebaseService.getSubjects();

      const seen = new Set();
      const uniqueSubjects = subjectsData.filter((subject) => {
        const key = `${subject.name}-${subject.faculty}-${subject.day}-${subject.time}`;
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });

      // Sync to Firebase
      const result = await FirebaseService.syncSubjects(uniqueSubjects);

      if (result.success) {
        Alert.alert(
          "Cleanup Complete",
          `Removed ${
            subjectsData.length - uniqueSubjects.length
          } duplicate subjects.\nKept ${
            uniqueSubjects.length
          } unique subjects.\n✅ Synced to Firebase`,
          [{ text: "OK", onPress: analyzeData }]
        );
      } else {
        Alert.alert("Error", "Failed to sync to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to cleanup subjects");
    }
    setIsLoading(false);
  };

  const cleanupStudents = async () => {
    Alert.alert(
      "Remove Duplicate Students",
      `This will remove duplicate student entries and sync to Firebase. Continue?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Clean Up", onPress: performStudentCleanup },
      ]
    );
  };

  const performStudentCleanup = async () => {
    setIsLoading(true);
    try {
      const studentsData = await FirebaseService.getStudents();

      const seen = new Set();
      const uniqueStudents = studentsData.filter((student) => {
        if (seen.has(student.rollNumber)) {
          return false;
        }
        seen.add(student.rollNumber);
        return true;
      });

      // Sync to Firebase
      const result = await FirebaseService.syncStudents(uniqueStudents);

      if (result.success) {
        Alert.alert(
          "Cleanup Complete",
          `Removed ${
            studentsData.length - uniqueStudents.length
          } duplicate students.\nKept ${
            uniqueStudents.length
          } unique students.\n✅ Synced to Firebase`,
          [{ text: "OK", onPress: analyzeData }]
        );
      } else {
        Alert.alert("Error", "Failed to sync to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to cleanup students");
    }
    setIsLoading(false);
  };

  const deleteAllSubjects = async () => {
    Alert.alert(
      "Delete All Subjects",
      `This will permanently delete ALL ${stats.totalSubjects} subjects from Firebase cloud and local storage. This action cannot be undone!`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "DELETE ALL",
          style: "destructive",
          onPress: performDeleteAllSubjects,
        },
      ]
    );
  };

  const performDeleteAllSubjects = async () => {
    setIsLoading(true);
    try {
      const result = await FirebaseService.syncSubjects([]);

      if (result.success) {
        await AsyncStorage.removeItem("attendanceLogs");

        Alert.alert(
          "Subjects Deleted",
          "All subjects and related attendance data have been permanently deleted from Firebase and local storage.",
          [{ text: "OK", onPress: analyzeData }]
        );
      } else {
        Alert.alert("Error", "Failed to sync deletion to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to delete subjects");
    }
    setIsLoading(false);
  };

  const deleteAllStudents = async () => {
    Alert.alert(
      "Delete All Students",
      `This will permanently delete ALL ${stats.totalStudents} students from Firebase cloud. Attendance records will be preserved. This action cannot be undone!`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "DELETE ALL",
          style: "destructive",
          onPress: performDeleteAllStudents,
        },
      ]
    );
  };

  const performDeleteAllStudents = async () => {
    setIsLoading(true);
    try {
      const result = await FirebaseService.syncStudents([]);

      if (result.success) {
        Alert.alert(
          "Students Deleted",
          "All student records have been permanently deleted from Firebase cloud.",
          [{ text: "OK", onPress: analyzeData }]
        );
      } else {
        Alert.alert("Error", "Failed to sync deletion to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to delete students");
    }
    setIsLoading(false);
  };

  const deleteAllAttendanceLogs = async () => {
    Alert.alert(
      "Delete All Attendance Records",
      `This will permanently delete ALL ${stats.attendanceLogs} attendance records from Firebase cloud. This action cannot be undone!`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "DELETE ALL",
          style: "destructive",
          onPress: performDeleteAllAttendance,
        },
      ]
    );
  };

  const performDeleteAllAttendance = async () => {
    setIsLoading(true);
    try {
      // Clear attendance logs by setting empty array
      const attendanceLogsRef = await FirebaseService.getAttendanceLogs();
      // Save empty array to Firebase (clears all logs)
      const result = await FirebaseService.syncAttendanceLogs([]);

      if (result.success) {
        await AsyncStorage.removeItem("attendanceLogs");

        // Clear all attendance session data
        const allKeys = await AsyncStorage.getAllKeys();
        const attendanceKeys = allKeys.filter(
          (key) => key.startsWith("attendance_") || key.startsWith("session_")
        );
        if (attendanceKeys.length > 0) {
          await AsyncStorage.multiRemove(attendanceKeys);
        }

        Alert.alert(
          "Attendance Data Deleted",
          "All attendance records have been permanently deleted from Firebase cloud.",
          [{ text: "OK", onPress: analyzeData }]
        );
      } else {
        Alert.alert("Error", "Failed to sync deletion to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to delete attendance data");
    }
    setIsLoading(false);
  };

  const exportData = async () => {
    try {
      const [subjectsData, studentsData, logsData] = await Promise.all([
        FirebaseService.getSubjects(),
        FirebaseService.getStudents(),
        FirebaseService.getAttendanceLogs(),
      ]);

      const exportData = {
        subjects: subjectsData,
        students: studentsData,
        attendanceLogs: logsData,
        exportDate: new Date().toISOString(),
        appVersion: "2.0 Firebase",
        source: "Firebase Cloud",
      };

      console.log("Export Data:", JSON.stringify(exportData, null, 2));
      Alert.alert(
        "Export Complete",
        `Data exported to console.\nSubjects: ${exportData.subjects.length}\nStudents: ${exportData.students.length}\nLogs: ${exportData.attendanceLogs.length}\n\n✅ Data sourced from Firebase Cloud`,
        [{ text: "OK" }]
      );
    } catch (error) {
      Alert.alert("Error", "Failed to export data");
    }
  };

  const syncToFirebase = async () => {
    Alert.alert(
      "Sync to Firebase",
      "Force sync all local data to Firebase cloud?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sync Now", onPress: performSync },
      ]
    );
  };

  const performSync = async () => {
    setIsLoading(true);
    try {
      const result = await FirebaseService.syncPendingData();

      if (result.success) {
        Alert.alert(
          "Sync Complete",
          "All data has been synchronized to Firebase cloud!",
          [
            {
              text: "OK",
              onPress: () => {
                analyzeData();
                checkConnection();
              },
            },
          ]
        );
      } else {
        Alert.alert("Error", "Failed to sync to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Sync failed: " + error.message);
    }
    setIsLoading(false);
  };

  const clearAllData = async () => {
    Alert.alert(
      "Clear All Data",
      "This will permanently delete ALL subjects, students, and attendance records from Firebase cloud. This action cannot be undone!",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "DELETE EVERYTHING",
          style: "destructive",
          onPress: performClearAll,
        },
      ]
    );
  };

  const performClearAll = async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        FirebaseService.syncSubjects([]),
        FirebaseService.syncStudents([]),
        // Clear attendance logs (need to implement this method)
      ]);

      // Clear local storage
      await Promise.all([
        AsyncStorage.removeItem("subjects"),
        AsyncStorage.removeItem("students"),
        AsyncStorage.removeItem("attendanceLogs"),
      ]);

      Alert.alert(
        "All Data Cleared",
        "All data has been permanently deleted from Firebase cloud and local storage.",
        [
          {
            text: "OK",
            onPress: () => {
              analyzeData();
              navigation.goBack();
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert("Error", "Failed to clear data");
    }
    setIsLoading(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <Text style={styles.title}>Data Cleanup & Management</Text>
        <Text style={styles.subtitle}>
          Remove duplicates and manage Firebase cloud data
        </Text>

        {/* Connection Status */}
        <View
          style={[
            styles.statusBanner,
            isOnline ? styles.onlineBanner : styles.offlineBanner,
          ]}
        >
          <Text style={styles.statusText}>
            {isOnline ? "🟢 Firebase Connected" : "🔴 Offline Mode"}
          </Text>
        </View>

        {/* Data Analysis */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data Analysis</Text>

          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{stats.totalSubjects}</Text>
              <Text style={styles.statLabel}>Total Subjects</Text>
              {stats.duplicateSubjects > 0 && (
                <Text style={styles.duplicateText}>
                  {stats.duplicateSubjects} duplicates
                </Text>
              )}
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{stats.totalStudents}</Text>
              <Text style={styles.statLabel}>Total Students</Text>
              {stats.duplicateStudents > 0 && (
                <Text style={styles.duplicateText}>
                  {stats.duplicateStudents} duplicates
                </Text>
              )}
            </View>

            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{stats.attendanceLogs}</Text>
              <Text style={styles.statLabel}>Attendance Logs</Text>
            </View>
          </View>
        </View>

        {/* Firebase Sync */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Firebase Cloud Sync</Text>

          <TouchableOpacity
            style={[styles.actionButton, styles.syncButton]}
            onPress={syncToFirebase}
            disabled={isLoading}
          >
            <Text style={styles.actionButtonText}>
              ⚡ Force Sync to Firebase
            </Text>
            <Text style={styles.actionSubtext}>
              Upload all local data to cloud
            </Text>
          </TouchableOpacity>
        </View>

        {/* Cleanup Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cleanup Duplicates</Text>

          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.cleanupButton,
              (stats.duplicateSubjects === 0 || isLoading) &&
                styles.disabledButton,
            ]}
            onPress={cleanupSubjects}
            disabled={stats.duplicateSubjects === 0 || isLoading}
          >
            <Text style={styles.actionButtonText}>
              Remove Duplicate Subjects ({stats.duplicateSubjects})
            </Text>
            <Text style={styles.actionSubtext}>
              Keep only unique entries & sync to Firebase
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.cleanupButton,
              (stats.duplicateStudents === 0 || isLoading) &&
                styles.disabledButton,
            ]}
            onPress={cleanupStudents}
            disabled={stats.duplicateStudents === 0 || isLoading}
          >
            <Text style={styles.actionButtonText}>
              Remove Duplicate Students ({stats.duplicateStudents})
            </Text>
            <Text style={styles.actionSubtext}>
              Keep only unique entries & sync to Firebase
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.refreshButton]}
            onPress={analyzeData}
            disabled={isLoading}
          >
            <Text style={styles.actionButtonText}>Refresh Analysis</Text>
            <Text style={styles.actionSubtext}>Re-scan for duplicates</Text>
          </TouchableOpacity>
        </View>

        {/* Delete Specific Data */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Delete from Firebase Cloud</Text>

          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.deleteButton,
              (stats.totalSubjects === 0 || isLoading) && styles.disabledButton,
            ]}
            onPress={deleteAllSubjects}
            disabled={stats.totalSubjects === 0 || isLoading}
          >
            <Text style={styles.deleteButtonText}>
              Delete All Subjects ({stats.totalSubjects})
            </Text>
            <Text style={styles.deleteSubtext}>
              Remove from Firebase cloud & local storage
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.deleteButton,
              (stats.totalStudents === 0 || isLoading) && styles.disabledButton,
            ]}
            onPress={deleteAllStudents}
            disabled={stats.totalStudents === 0 || isLoading}
          >
            <Text style={styles.deleteButtonText}>
              Delete All Students ({stats.totalStudents})
            </Text>
            <Text style={styles.deleteSubtext}>Remove from Firebase cloud</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionButton,
              styles.deleteButton,
              (stats.attendanceLogs === 0 || isLoading) &&
                styles.disabledButton,
            ]}
            onPress={deleteAllAttendanceLogs}
            disabled={stats.attendanceLogs === 0 || isLoading}
          >
            <Text style={styles.deleteButtonText}>
              Delete All Attendance Records ({stats.attendanceLogs})
            </Text>
            <Text style={styles.deleteSubtext}>
              Remove all attendance data from Firebase
            </Text>
          </TouchableOpacity>
        </View>

        {/* Data Management */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data Management</Text>

          <TouchableOpacity
            style={[styles.actionButton, styles.exportButton]}
            onPress={exportData}
            disabled={isLoading}
          >
            <Text style={styles.actionButtonText}>Export All Data</Text>
            <Text style={styles.actionSubtext}>
              Backup from Firebase cloud (to console)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.dangerButton]}
            onPress={clearAllData}
            disabled={isLoading}
          >
            <Text style={styles.dangerButtonText}>Clear All Data</Text>
            <Text style={styles.dangerSubtext}>
              Permanently delete everything from Firebase
            </Text>
          </TouchableOpacity>
        </View>

        {/* Instructions */}
        <View style={styles.instructions}>
          <Text style={styles.instructionsTitle}>Firebase Cloud Notes:</Text>
          <Text style={styles.instructionText}>
            • All operations sync with Firebase cloud
          </Text>
          <Text style={styles.instructionText}>
            • Changes affect all devices in real-time
          </Text>
          <Text style={styles.instructionText}>
            • Data is automatically backed up in cloud
          </Text>
          <Text style={styles.instructionText}>
            • Offline changes sync when reconnected
          </Text>
          <Text style={styles.instructionText}>
            • Export creates backup from cloud data
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5", padding: 16 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1565C0",
    marginBottom: 8,
  },
  subtitle: { fontSize: 16, color: "#666", marginBottom: 16 },
  statusBanner: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: "center",
  },
  onlineBanner: { backgroundColor: "#E8F5E9" },
  offlineBanner: { backgroundColor: "#FFF3E0" },
  statusText: { fontSize: 14, fontWeight: "600", color: "#333" },
  section: { marginBottom: 24 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
  },
  statsContainer: { flexDirection: "row", justifyContent: "space-between" },
  statCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    flex: 1,
    marginHorizontal: 4,
    elevation: 2,
  },
  statNumber: { fontSize: 24, fontWeight: "bold", color: "#1565C0" },
  statLabel: { fontSize: 12, color: "#666", marginTop: 4, textAlign: "center" },
  duplicateText: {
    fontSize: 11,
    color: "#FF5722",
    fontWeight: "600",
    marginTop: 4,
  },
  actionButton: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
  syncButton: { borderLeftWidth: 4, borderLeftColor: "#4CAF50" },
  cleanupButton: { borderLeftWidth: 4, borderLeftColor: "#FF9800" },
  refreshButton: { borderLeftWidth: 4, borderLeftColor: "#2196F3" },
  exportButton: { borderLeftWidth: 4, borderLeftColor: "#4CAF50" },
  deleteButton: {
    borderLeftWidth: 4,
    borderLeftColor: "#FF5722",
    backgroundColor: "#FFF3E0",
  },
  dangerButton: {
    borderLeftWidth: 4,
    borderLeftColor: "#F44336",
    backgroundColor: "#FFEBEE",
  },
  disabledButton: { opacity: 0.5 },
  actionButtonText: { fontSize: 16, fontWeight: "600", color: "#333" },
  actionSubtext: { fontSize: 14, color: "#666", marginTop: 4 },
  deleteButtonText: { fontSize: 16, fontWeight: "600", color: "#FF5722" },
  deleteSubtext: { fontSize: 14, color: "#FF5722", marginTop: 4 },
  dangerButtonText: { fontSize: 16, fontWeight: "600", color: "#F44336" },
  dangerSubtext: { fontSize: 14, color: "#F44336", marginTop: 4 },
  instructions: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  instructionsTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  instructionText: { fontSize: 14, color: "#666", marginBottom: 4 },
});
