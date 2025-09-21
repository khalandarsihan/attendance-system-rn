// src/screens/TeacherReportsScreen.js - Firebase Version (unchanged - already works with Firebase)
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import FirebaseService from "../services/FirebaseService";

export default function TeacherReportsScreen({ route }) {
  const { faculty, facultyName } = route.params;
  const [mySubjects, setMySubjects] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState("week");
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    loadTeacherReports();
  }, []);

  const loadTeacherReports = async () => {
    setRefreshing(true);
    try {
      const [subjectsData, logsData] = await Promise.all([
        FirebaseService.getSubjects(),
        FirebaseService.getAttendanceLogs(faculty),
      ]);

      const facultySubjects = subjectsData.filter(
        (subject) => subject.faculty === faculty
      );
      setMySubjects(facultySubjects);
      setAttendanceLogs(logsData);

      const connected = await FirebaseService.checkConnection();
      setIsOnline(connected);
    } catch (error) {
      console.log("Error loading teacher reports:", error);
    }
    setRefreshing(false);
  };

  const getFilteredLogs = () => {
    const periodDays =
      selectedPeriod === "week" ? 7 : selectedPeriod === "month" ? 30 : 365;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - periodDays);

    return attendanceLogs.filter((log) => {
      const logDate = new Date(log.date);
      return logDate >= cutoffDate;
    });
  };

  const getOverallStats = () => {
    const filteredLogs = getFilteredLogs();
    const totalClasses = filteredLogs.length;

    let totalDuration = 0;
    let totalScheduled = 0;
    let totalLateStarts = 0;
    let totalShortClasses = 0;
    let totalAttendancePercentage = 0;

    filteredLogs.forEach((log) => {
      if (log.actualDuration) totalDuration += log.actualDuration;
      if (log.classSession?.scheduledDuration)
        totalScheduled += log.classSession.scheduledDuration;
      if (log.classSession?.isLateStart) totalLateStarts++;
      if (log.classSession?.isShortClass) totalShortClasses++;

      const presentCount = Object.values(log.attendance).filter(
        (a) => (typeof a === "string" ? a : a.status) === "present"
      ).length;
      const totalMarked = Object.keys(log.attendance).length;
      if (totalMarked > 0) {
        totalAttendancePercentage += (presentCount / totalMarked) * 100;
      }
    });

    return {
      totalClasses,
      averageDuration:
        totalClasses > 0 ? Math.round(totalDuration / totalClasses) : 0,
      averageScheduled:
        totalClasses > 0 ? Math.round(totalScheduled / totalClasses) : 0,
      overallEfficiency:
        totalScheduled > 0
          ? Math.round((totalDuration / totalScheduled) * 100)
          : 0,
      punctualityRate:
        totalClasses > 0
          ? Math.round(((totalClasses - totalLateStarts) / totalClasses) * 100)
          : 100,
      completionRate:
        totalClasses > 0
          ? Math.round(
              ((totalClasses - totalShortClasses) / totalClasses) * 100
            )
          : 100,
      averageAttendance:
        totalClasses > 0
          ? Math.round(totalAttendancePercentage / totalClasses)
          : 0,
    };
  };

  const overallStats = getOverallStats();

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={loadTeacherReports}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.facultyName}>{facultyName}</Text>
          <Text style={styles.facultyCode}>Faculty Code: {faculty}</Text>
          <Text
            style={[
              styles.statusText,
              isOnline ? styles.onlineText : styles.offlineText,
            ]}
          >
            {isOnline ? "🟢 Firebase Connected" : "🔴 Offline Mode"}
          </Text>
        </View>

        <View style={styles.periodSelector}>
          <TouchableOpacity
            style={[
              styles.periodButton,
              selectedPeriod === "week" && styles.selectedPeriod,
            ]}
            onPress={() => setSelectedPeriod("week")}
          >
            <Text
              style={[
                styles.periodText,
                selectedPeriod === "week" && styles.selectedPeriodText,
              ]}
            >
              Week
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.periodButton,
              selectedPeriod === "month" && styles.selectedPeriod,
            ]}
            onPress={() => setSelectedPeriod("month")}
          >
            <Text
              style={[
                styles.periodText,
                selectedPeriod === "month" && styles.selectedPeriodText,
              ]}
            >
              Month
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.periodButton,
              selectedPeriod === "year" && styles.selectedPeriod,
            ]}
            onPress={() => setSelectedPeriod("year")}
          >
            <Text
              style={[
                styles.periodText,
                selectedPeriod === "year" && styles.selectedPeriodText,
              ]}
            >
              Year
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overall Performance</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{overallStats.totalClasses}</Text>
              <Text style={styles.statLabel}>Classes Held</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>
                {overallStats.overallEfficiency}%
              </Text>
              <Text style={styles.statLabel}>Time Efficiency</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>
                {overallStats.averageAttendance}%
              </Text>
              <Text style={styles.statLabel}>Avg Attendance</Text>
            </View>
          </View>

          <View style={styles.performanceMetrics}>
            <View style={styles.metricRow}>
              <Text style={styles.metricLabel}>Punctuality Rate:</Text>
              <Text
                style={[
                  styles.metricValue,
                  {
                    color:
                      overallStats.punctualityRate >= 90
                        ? "#4CAF50"
                        : "#FF9800",
                  },
                ]}
              >
                {overallStats.punctualityRate}%
              </Text>
            </View>
            <View style={styles.metricRow}>
              <Text style={styles.metricLabel}>Class Completion Rate:</Text>
              <Text
                style={[
                  styles.metricValue,
                  {
                    color:
                      overallStats.completionRate >= 90 ? "#4CAF50" : "#FF9800",
                  },
                ]}
              >
                {overallStats.completionRate}%
              </Text>
            </View>
            <View style={styles.metricRow}>
              <Text style={styles.metricLabel}>Average Duration:</Text>
              <Text style={styles.metricValue}>
                {overallStats.averageDuration} / {overallStats.averageScheduled}{" "}
                min
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Performance Insights</Text>
          <View style={styles.tipsContainer}>
            {overallStats.punctualityRate < 90 && (
              <View style={styles.tipCard}>
                <Text style={styles.tipText}>
                  Consider setting reminders to improve class start punctuality
                </Text>
              </View>
            )}
            {overallStats.completionRate < 90 && (
              <View style={styles.tipCard}>
                <Text style={styles.tipText}>
                  Focus on completing full scheduled class duration
                </Text>
              </View>
            )}
            {overallStats.averageAttendance < 75 && (
              <View style={styles.tipCard}>
                <Text style={styles.tipText}>
                  Student engagement strategies may help improve attendance
                </Text>
              </View>
            )}
            {overallStats.overallEfficiency >= 95 && (
              <View style={[styles.tipCard, styles.successTip]}>
                <Text style={styles.successText}>
                  Excellent time management! Keep up the great work.
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5" },
  header: { backgroundColor: "#2E7D32", padding: 20, alignItems: "center" },
  facultyName: { fontSize: 20, fontWeight: "bold", color: "white" },
  facultyCode: { fontSize: 14, color: "#C8E6C9", marginTop: 4 },
  statusText: { fontSize: 12, marginTop: 8, fontWeight: "600" },
  onlineText: { color: "#4CAF50" },
  offlineText: { color: "#FF5722" },
  periodSelector: {
    flexDirection: "row",
    backgroundColor: "white",
    margin: 16,
    borderRadius: 12,
    padding: 4,
  },
  periodButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  selectedPeriod: { backgroundColor: "#2E7D32" },
  periodText: { fontSize: 14, color: "#666", fontWeight: "500" },
  selectedPeriodText: { color: "white", fontWeight: "600" },
  section: { margin: 16 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  statCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    flex: 1,
    marginHorizontal: 4,
    elevation: 2,
  },
  statNumber: { fontSize: 24, fontWeight: "bold", color: "#2E7D32" },
  statLabel: { fontSize: 12, color: "#666", marginTop: 4, textAlign: "center" },
  performanceMetrics: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    elevation: 2,
  },
  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  metricLabel: { fontSize: 14, color: "#333" },
  metricValue: { fontSize: 14, fontWeight: "600", color: "#333" },
  tipsContainer: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    elevation: 2,
  },
  tipCard: {
    backgroundColor: "#FFF3E0",
    borderLeftWidth: 4,
    borderLeftColor: "#FF9800",
    padding: 12,
    marginBottom: 8,
    borderRadius: 4,
  },
  successTip: { backgroundColor: "#E8F5E9", borderLeftColor: "#4CAF50" },
  tipText: { fontSize: 14, color: "#333" },
  successText: { fontSize: 14, color: "#2E7D32", fontWeight: "500" },
});
