// src/screens/DailySummaryScreen.js - Updated with Firebase Real-time Sync
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  RefreshControl,
  Modal,
  FlatList,
  TextInput,
} from "react-native";
import FirebaseService from "../services/FirebaseService";

export default function DailySummaryScreen({ navigation }) {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [selectedTeacher, setSelectedTeacher] = useState("all");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTeacherPicker, setShowTeacherPicker] = useState(false);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [dailyLogs, setDailyLogs] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [dateOptions, setDateOptions] = useState([]);
  const [searchStudent, setSearchStudent] = useState("");
  const [isOnline, setIsOnline] = useState(true);

  const facultyList = [
    { code: "all", name: "All Teachers" },
    { code: "KS", name: "Khalandar Sihan Saqaufi" },
    { code: "MJ", name: "Muhammad Jamal Saqaufi" },
    { code: "JM", name: "Jaish Muhammad Saqaufi" },
    { code: "SH", name: "Muhammad Shakeel Sir" },
  ];

  useEffect(() => {
    loadDailyData();
    generateDateOptions();
    checkFirebaseConnection();

    // Subscribe to real-time updates
    const unsubscribe = FirebaseService.subscribeToAttendanceLogs((logs) => {
      filterAndSetLogs(logs);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [selectedDate, selectedTeacher]);

  const checkFirebaseConnection = async () => {
    const connected = await FirebaseService.checkConnection();
    setIsOnline(connected);
  };

  const formatDelay = (minutes) => {
    if (!minutes || minutes < 60) {
      return `${minutes || 0}min`;
    } else {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      if (remainingMinutes === 0) {
        return `${hours}h`;
      } else {
        return `${hours}h ${remainingMinutes}min`;
      }
    }
  };

  const generateDateOptions = () => {
    const options = [];
    const today = new Date();

    for (let i = 0; i < 30; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const dateString = date.toISOString().split("T")[0];
      const dayName = date.toLocaleDateString("en", { weekday: "long" });
      const formattedDate = date.toLocaleDateString("en", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });

      options.push({
        date: dateString,
        display: `${formattedDate} (${dayName})`,
        isToday: i === 0,
        isYesterday: i === 1,
      });
    }

    setDateOptions(options);
  };

  const filterAndSetLogs = (allLogs) => {
    let filteredLogs = allLogs.filter((log) => log.date === selectedDate);

    if (selectedTeacher !== "all") {
      filteredLogs = filteredLogs.filter(
        (log) => log.faculty === selectedTeacher
      );
    }

    setDailyLogs(filteredLogs);
  };

  const loadDailyData = async () => {
    setRefreshing(true);
    try {
      // Load from Firebase with automatic fallback to local storage
      const [logsData, studentsData, subjectsData] = await Promise.all([
        FirebaseService.getAttendanceLogs(),
        FirebaseService.getStudents(),
        FirebaseService.getSubjects(),
      ]);

      // Filter logs by date and teacher
      filterAndSetLogs(logsData);
      setStudents(studentsData);
      setSubjects(subjectsData);

      // Check connection status
      const connected = await FirebaseService.checkConnection();
      setIsOnline(connected);
    } catch (error) {
      console.log("Error loading daily data:", error);
    }
    setRefreshing(false);
  };

  const getTeacherName = (code) => {
    const teacher = facultyList.find((f) => f.code === code);
    return teacher ? teacher.name : code;
  };

  const formatTime = (timeString) => {
    if (!timeString) return "N/A";
    return new Date(timeString).toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getAttendanceStats = (attendance) => {
    const statuses = Object.values(attendance).map((item) =>
      typeof item === "string" ? item : item.status
    );

    return {
      present: statuses.filter((s) => s === "present").length,
      late: statuses.filter((s) => s === "late").length,
      absent: statuses.filter((s) => s === "absent").length,
      total: statuses.length,
    };
  };

  const getDailyOverview = () => {
    const totalClasses = dailyLogs.length;
    const activeFaculty = [...new Set(dailyLogs.map((log) => log.faculty))]
      .length;

    let totalPresent = 0;
    let totalLate = 0;
    let totalAbsent = 0;
    let totalPossible = 0;
    let lateStarts = 0;
    let shortClasses = 0;

    dailyLogs.forEach((log) => {
      const stats = getAttendanceStats(log.attendance);
      totalPresent += stats.present;
      totalLate += stats.late;
      totalAbsent += stats.absent;
      totalPossible += stats.total;

      if (log.classSession?.isLateStart) lateStarts++;
      if (log.classSession?.isShortClass) shortClasses++;
    });

    return {
      totalClasses,
      activeFaculty,
      totalPresent,
      totalLate,
      totalAbsent,
      totalPossible,
      lateStarts,
      shortClasses,
      averageAttendance:
        totalPossible > 0
          ? Math.round((totalPresent / totalPossible) * 100)
          : 0,
    };
  };

  const getStudentAttendanceForDay = () => {
    const studentAttendance = {};

    students.forEach((student) => {
      studentAttendance[student.id] = {
        ...student,
        classes: [],
        totalPresent: 0,
        totalLate: 0,
        totalAbsent: 0,
        totalClasses: 0,
      };
    });

    dailyLogs.forEach((log) => {
      Object.entries(log.attendance).forEach(([studentId, attendance]) => {
        if (studentAttendance[studentId]) {
          const status =
            typeof attendance === "string" ? attendance : attendance.status;
          const classInfo = {
            subjectName: log.subjectName,
            faculty: log.faculty,
            time: log.scheduledTime,
            status,
            timestamp:
              typeof attendance === "object" ? attendance.timestamp : null,
          };

          studentAttendance[studentId].classes.push(classInfo);
          studentAttendance[studentId].totalClasses++;

          if (status === "present") studentAttendance[studentId].totalPresent++;
          else if (status === "late") studentAttendance[studentId].totalLate++;
          else if (status === "absent")
            studentAttendance[studentId].totalAbsent++;
        }
      });
    });

    return Object.values(studentAttendance)
      .filter((student) => student.totalClasses > 0)
      .sort((a, b) => {
        const aPercentage =
          a.totalClasses > 0 ? (a.totalPresent / a.totalClasses) * 100 : 0;
        const bPercentage =
          b.totalClasses > 0 ? (b.totalPresent / b.totalClasses) * 100 : 0;
        return bPercentage - aPercentage;
      });
  };

  const openStudentModal = (student) => {
    setSelectedStudent(student);
    setShowStudentModal(true);
  };

  const getFilteredStudents = () => {
    const studentData = getStudentAttendanceForDay();
    if (!searchStudent.trim()) return studentData;

    const searchTerm = searchStudent.toLowerCase().trim();

    return studentData.filter((student) => {
      const name = student.name ? student.name.toLowerCase() : "";
      const rollNumber = student.rollNumber
        ? student.rollNumber.toLowerCase()
        : "";
      const className = student.className
        ? student.className.toLowerCase()
        : "";

      return (
        name.includes(searchTerm) ||
        rollNumber.includes(searchTerm) ||
        className.includes(searchTerm)
      );
    });
  };

  const renderClassCard = ({ item: log }) => {
    const stats = getAttendanceStats(log.attendance);
    const isLateStart = log.classSession?.isLateStart;
    const isShortClass = log.classSession?.isShortClass;

    return (
      <View style={styles.classCard}>
        <View style={styles.classHeader}>
          <Text style={styles.className}>{log.subjectName}</Text>
          <Text style={styles.facultyName}>
            {getTeacherName(log.faculty)} ({log.faculty})
          </Text>
        </View>

        <View style={styles.timingInfo}>
          <View style={styles.timingRow}>
            <Text style={styles.timingLabel}>Scheduled:</Text>
            <Text style={styles.timingValue}>{log.scheduledTime}</Text>
          </View>
          <View style={styles.timingRow}>
            <Text style={styles.timingLabel}>Started:</Text>
            <Text style={[styles.timingValue, isLateStart && styles.lateText]}>
              {formatTime(log.classSession?.startTime)}
              {isLateStart &&
                ` (${formatDelay(log.classSession?.delayMinutes)} late)`}
            </Text>
          </View>
        </View>

        <View style={styles.attendanceGrid}>
          <View style={[styles.attendanceStat, styles.presentStat]}>
            <Text style={styles.attendanceNumber}>{stats.present}</Text>
            <Text style={styles.attendanceLabel}>Present</Text>
          </View>
          <View style={[styles.attendanceStat, styles.lateStat]}>
            <Text style={styles.attendanceNumber}>{stats.late}</Text>
            <Text style={styles.attendanceLabel}>Late</Text>
          </View>
          <View style={[styles.attendanceStat, styles.absentStat]}>
            <Text style={styles.attendanceNumber}>{stats.absent}</Text>
            <Text style={styles.attendanceLabel}>Absent</Text>
          </View>
          <View style={[styles.attendanceStat, styles.totalStat]}>
            <Text style={styles.attendanceNumber}>{stats.total}</Text>
            <Text style={styles.attendanceLabel}>Total</Text>
          </View>
        </View>

        <View style={styles.classFooter}>
          <Text style={styles.attendancePercentage}>
            Attendance:{" "}
            {stats.total > 0
              ? Math.round((stats.present / stats.total) * 100)
              : 0}
            %
          </Text>
          <Text style={styles.syncStatus}>
            {log.syncedAt ? "✅ Synced" : "⏳ Pending"}
          </Text>
        </View>
      </View>
    );
  };

  const overview = getDailyOverview();
  const studentSummary = getFilteredStudents();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Daily Summary {isOnline ? "🟢" : "🔴"}</Text>
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={styles.filterButton}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={styles.filterButtonText}>
              📅{" "}
              {new Date(selectedDate).toLocaleDateString("en", {
                month: "short",
                day: "numeric",
              })}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.filterButton}
            onPress={() => setShowTeacherPicker(true)}
          >
            <Text style={styles.filterButtonText}>
              👨‍🏫 {selectedTeacher === "all" ? "All" : selectedTeacher}
            </Text>
          </TouchableOpacity>
        </View>
        {!isOnline && (
          <Text style={styles.offlineText}>
            📡 Offline - showing cached data
          </Text>
        )}
      </View>

      {/* Date & Teacher Picker Modals - keeping existing modal code */}

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadDailyData} />
        }
      >
        {/* Overview Section */}
        <View style={styles.overviewSection}>
          <View style={styles.overviewHeader}>
            <Text style={styles.sectionTitle}>
              {selectedTeacher === "all"
                ? "All Teachers"
                : getTeacherName(selectedTeacher)}
            </Text>
          </View>

          <View style={styles.overviewGrid}>
            <View style={styles.overviewCard}>
              <Text style={styles.overviewNumber}>{overview.totalClasses}</Text>
              <Text style={styles.overviewLabel}>Classes</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={styles.overviewNumber}>
                {overview.activeFaculty}
              </Text>
              <Text style={styles.overviewLabel}>Faculty</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={styles.overviewNumber}>
                {overview.averageAttendance}%
              </Text>
              <Text style={styles.overviewLabel}>Avg</Text>
            </View>
            <View style={styles.overviewCard}>
              <Text style={styles.overviewNumber}>{overview.totalPresent}</Text>
              <Text style={styles.overviewLabel}>Present</Text>
            </View>
          </View>
        </View>

        {/* Classes Detail */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Classes Detail</Text>
          {dailyLogs.length > 0 ? (
            <FlatList
              data={dailyLogs}
              keyExtractor={(item, index) => `${item.subjectId}-${index}`}
              renderItem={renderClassCard}
              scrollEnabled={false}
            />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                No classes found for {selectedDate}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F5F5",
  },
  header: {
    backgroundColor: "#1565C0",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "white",
    textAlign: "center",
    marginBottom: 12,
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  filterButton: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    flex: 0.45,
    alignItems: "center",
  },
  filterButtonText: {
    color: "white",
    fontSize: 14,
    fontWeight: "600",
  },
  offlineText: {
    color: "#FFD700",
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
    fontWeight: "600",
  },
  overviewSection: {
    backgroundColor: "white",
    margin: 16,
    borderRadius: 12,
    padding: 16,
    elevation: 2,
  },
  overviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  overviewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  overviewCard: {
    backgroundColor: "#F8F9FA",
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
    width: "48%",
    marginBottom: 8,
  },
  overviewNumber: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#1565C0",
  },
  overviewLabel: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  section: {
    margin: 16,
  },
  classCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
  classHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  className: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  facultyName: {
    fontSize: 14,
    color: "#666",
  },
  timingInfo: {
    backgroundColor: "#F8F9FA",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  timingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  timingLabel: {
    fontSize: 14,
    color: "#666",
  },
  timingValue: {
    fontSize: 14,
    color: "#333",
    fontWeight: "500",
  },
  lateText: {
    color: "#FF5722",
  },
  attendanceGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  attendanceStat: {
    alignItems: "center",
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
  },
  presentStat: {
    backgroundColor: "#E8F5E9",
  },
  lateStat: {
    backgroundColor: "#FFF3E0",
  },
  absentStat: {
    backgroundColor: "#FFEBEE",
  },
  totalStat: {
    backgroundColor: "#F3E5F5",
  },
  attendanceNumber: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  attendanceLabel: {
    fontSize: 12,
    color: "#666",
    marginTop: 2,
  },
  classFooter: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  attendancePercentage: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4CAF50",
  },
  syncStatus: {
    fontSize: 12,
    color: "#999",
  },
  emptyState: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 32,
    alignItems: "center",
    elevation: 1,
  },
  emptyText: {
    color: "#999",
    fontSize: 16,
  },
});
