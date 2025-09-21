// src/screens/TeacherAttendanceScreen.js - Updated with Firebase Sync
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  SafeAreaView,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import FirebaseService from "../services/FirebaseService";

export default function TeacherAttendanceScreen({ route, navigation }) {
  const { subject, faculty } = route.params;
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [classSession, setClassSession] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [defaultApplied, setDefaultApplied] = useState(false);
  const [date] = useState(new Date().toISOString().split("T")[0]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Update current time every minute
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    loadStudents();
    loadExistingSession();
  }, []);

  const loadStudents = async () => {
    try {
      // Load students from Firebase (with local fallback)
      const studentsData = await FirebaseService.getStudents();
      setStudents(studentsData);
    } catch (error) {
      console.log("Error loading students:", error);
    }
  };

  const loadExistingSession = async () => {
    try {
      const sessionKey = `session_${subject.id}_${date}`;
      const sessionData = await AsyncStorage.getItem(sessionKey);

      if (sessionData) {
        const session = JSON.parse(sessionData);
        setClassSession(session);

        // Load attendance for this session
        const attendanceKey = `attendance_${subject.id}_${date}`;
        const attendanceData = await AsyncStorage.getItem(attendanceKey);
        if (attendanceData) {
          const parsedData = JSON.parse(attendanceData);
          setAttendance(parsedData.attendance || {});
          setDefaultApplied(true);
        }
      }
    } catch (error) {
      console.log("Error loading session:", error);
    }
  };

  const normalizeTimeFormat = (timeString) => {
    if (!timeString) return timeString;
    let normalizedTime = timeString
      .replace(/\./g, ":")
      .replace(/\s*(AM|PM)\s*$/i, "");
    return normalizedTime;
  };

  const formatDelay = (minutes) => {
    if (minutes < 60) {
      return `${minutes}min`;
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

  const startClass = async () => {
    const startTime = new Date();
    const normalizedTime = normalizeTimeFormat(subject.time);

    let isLate = false;
    let delayMinutes = 0;

    if (normalizedTime && normalizedTime.includes("-")) {
      try {
        const [scheduledStartTime] = normalizedTime.split("-");
        const [hours, minutes] = scheduledStartTime.split(":").map(Number);

        if (!isNaN(hours) && !isNaN(minutes)) {
          const scheduledStart = new Date();
          scheduledStart.setHours(hours, minutes, 0, 0);

          delayMinutes = Math.round((startTime - scheduledStart) / (1000 * 60));
          isLate = delayMinutes > 5;
        }
      } catch (error) {
        console.log("Error parsing time:", error);
      }
    }

    const session = {
      subjectId: subject.id,
      subjectName: subject.name,
      faculty,
      date,
      startTime: startTime.toISOString(),
      scheduledStartTime: startTime.toISOString(),
      isLateStart: isLate,
      delayMinutes: isLate ? delayMinutes : 0,
      scheduledDuration: getScheduledDuration(),
    };

    setClassSession(session);

    try {
      const sessionKey = `session_${subject.id}_${date}`;
      await AsyncStorage.setItem(sessionKey, JSON.stringify(session));
    } catch (error) {
      console.log("Error saving session:", error);
    }

    if (isLate && delayMinutes > 0) {
      Alert.alert(
        "Late Start Alert",
        `Class started ${formatDelay(delayMinutes)} late.\nScheduled: ${
          subject.time
        }\nActual: ${startTime.toLocaleTimeString()}`,
        [{ text: "OK", onPress: showDefaultPresentPrompt }]
      );
    } else {
      Alert.alert(
        "Class Started",
        `${subject.name} session started successfully!`,
        [{ text: "OK", onPress: showDefaultPresentPrompt }]
      );
    }
  };

  const showDefaultPresentPrompt = () => {
    Alert.alert(
      "Quick Setup",
      "Mark all students as Present by default? You can then change individual students to Absent (A) or Late (L) as needed.",
      [
        {
          text: "Manual Marking",
          style: "cancel",
          onPress: () => {},
        },
        {
          text: "Mark All Present",
          onPress: applyDefaultPresent,
        },
      ]
    );
  };

  const applyDefaultPresent = () => {
    const timestamp = new Date().toISOString();
    const defaultAttendance = {};

    students.forEach((student) => {
      defaultAttendance[student.id] = {
        status: "present",
        timestamp,
        markedBy: faculty,
        isDefault: true,
      };
    });

    setAttendance(defaultAttendance);
    setDefaultApplied(true);

    Alert.alert(
      "All Students Marked Present",
      "All students have been marked as Present. Tap individual students to change to Absent (A) or Late (L) if needed.",
      [{ text: "OK" }]
    );
  };

  const getScheduledDuration = () => {
    const normalizedTime = normalizeTimeFormat(subject.time);

    if (!normalizedTime || !normalizedTime.includes("-")) {
      return 40;
    }

    try {
      const [startTime, endTime] = normalizedTime.split("-");
      const [startH, startM] = startTime.split(":").map(Number);
      const [endH, endM] = endTime.split(":").map(Number);

      if (isNaN(startH) || isNaN(startM) || isNaN(endH) || isNaN(endM)) {
        return 40;
      }

      return endH * 60 + endM - (startH * 60 + startM);
    } catch (error) {
      return 40;
    }
  };

  const markAttendance = (studentId, newStatus) => {
    const timestamp = new Date().toISOString();
    const updatedAttendance = {
      ...attendance,
      [studentId]: {
        status: newStatus,
        timestamp,
        markedBy: faculty,
        isDefault: false,
      },
    };
    setAttendance(updatedAttendance);
  };

  const quickToggleAttendance = (studentId) => {
    const currentStatus = attendance[studentId]?.status || "present";
    const nextStatus =
      currentStatus === "present"
        ? "absent"
        : currentStatus === "absent"
        ? "late"
        : "present";

    markAttendance(studentId, nextStatus);
  };

  const saveAttendance = async () => {
    if (!classSession) {
      Alert.alert("Error", "Please start the class session first");
      return;
    }

    const unmarkedStudents = students.filter(
      (student) => !attendance[student.id]
    );

    if (unmarkedStudents.length > 0) {
      Alert.alert(
        "Unmarked Students",
        `${unmarkedStudents.length} students are not marked. Do you want to:\n\n• Mark them as Present and save\n• Save with unmarked students\n• Cancel and mark manually`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Save Unmarked", onPress: performSave },
          {
            text: "Mark Present & Save",
            onPress: () => {
              const timestamp = new Date().toISOString();
              const updatedAttendance = { ...attendance };

              unmarkedStudents.forEach((student) => {
                updatedAttendance[student.id] = {
                  status: "present",
                  timestamp,
                  markedBy: faculty,
                  isDefault: true,
                };
              });

              setAttendance(updatedAttendance);
              setTimeout(performSave, 100);
            },
          },
        ]
      );
      return;
    }

    performSave();
  };

  const performSave = async () => {
    setIsSyncing(true);

    try {
      const attendanceData = {
        date,
        subjectId: subject.id,
        subjectName: subject.name,
        faculty,
        scheduledTime: subject.time,
        attendance,
        classSession,
        totalStudents: students.length,
        savedAt: new Date().toISOString(),
        actualDuration: classSession.actualDuration,
        efficiency: classSession.efficiency,
        defaultsApplied: defaultApplied,
      };

      // Save to local storage first
      const attendanceKey = `attendance_${subject.id}_${date}`;
      await AsyncStorage.setItem(attendanceKey, JSON.stringify(attendanceData));

      // Sync to Firebase
      const firebaseResult = await FirebaseService.saveAttendance(
        attendanceData
      );

      if (firebaseResult.success) {
        if (firebaseResult.offline) {
          Alert.alert(
            "Saved Locally",
            "Attendance saved on your device. Will sync to cloud when online.",
            [{ text: "OK" }]
          );
        } else {
          Alert.alert(
            "Success",
            "Attendance saved and synced to Firebase! All admins can now see this data.",
            [{ text: "OK" }]
          );
        }
      } else {
        Alert.alert(
          "Saved Locally",
          "Attendance saved on your device, but cloud sync failed. Will retry when online.",
          [{ text: "OK" }]
        );
      }
    } catch (error) {
      Alert.alert("Error", "Failed to save attendance: " + error.message);
    }

    setIsSyncing(false);
  };

  const getAttendanceCount = () => {
    const statuses = Object.values(attendance).map((item) =>
      typeof item === "string" ? item : item.status
    );
    const present = statuses.filter((status) => status === "present").length;
    const absent = statuses.filter((status) => status === "absent").length;
    const late = statuses.filter((status) => status === "late").length;
    const total = students.length;

    return {
      present,
      absent,
      late,
      total,
      unmarked: total - (present + absent + late),
    };
  };

  const formatTime = (timeString) => {
    return new Date(timeString).toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getClassDuration = () => {
    if (!classSession || !classSession.startTime) return 0;
    const startTime = new Date(classSession.startTime);
    const endTime = classSession.endTime
      ? new Date(classSession.endTime)
      : currentTime;
    return Math.round((endTime - startTime) / (1000 * 60));
  };

  const renderStudent = ({ item }) => {
    const studentAttendance = attendance[item.id];
    const status =
      typeof studentAttendance === "string"
        ? studentAttendance
        : studentAttendance?.status;
    const timestamp = studentAttendance?.timestamp;
    const isDefault = studentAttendance?.isDefault;

    return (
      <View style={styles.studentCard}>
        <TouchableOpacity
          style={styles.studentInfo}
          onPress={() => quickToggleAttendance(item.id)}
        >
          <Text style={styles.studentName}>{item.name}</Text>
          <Text style={styles.studentDetails}>
            Roll: {item.rollNumber} • {item.className}
          </Text>
          {timestamp && (
            <Text style={styles.timestampText}>
              {isDefault ? "Auto-marked" : "Manually marked"} at:{" "}
              {formatTime(timestamp)}
            </Text>
          )}
          <Text style={styles.tapHint}>Tap to cycle: P → A → L</Text>
        </TouchableOpacity>

        <View style={styles.attendanceButtons}>
          <TouchableOpacity
            style={[
              styles.statusButton,
              styles.presentButton,
              status === "present" && styles.activeButton,
            ]}
            onPress={() => markAttendance(item.id, "present")}
          >
            <Text style={styles.buttonText}>P</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.statusButton,
              styles.absentButton,
              status === "absent" && styles.activeButton,
            ]}
            onPress={() => markAttendance(item.id, "absent")}
          >
            <Text style={styles.buttonText}>A</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.statusButton,
              styles.lateButton,
              status === "late" && styles.activeButton,
            ]}
            onPress={() => markAttendance(item.id, "late")}
          >
            <Text style={styles.buttonText}>L</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const stats = getAttendanceCount();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.subjectTitle}>{subject.name}</Text>
        <Text style={styles.subjectDetails}>
          Faculty: {faculty} • {subject.day} • {subject.time}
        </Text>
        <Text style={styles.dateHeader}>
          {date} •{" "}
          {currentTime.toLocaleTimeString("en-US", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
          })}
        </Text>
        {isSyncing && (
          <Text style={styles.syncingText}>⚡ Syncing to Firebase...</Text>
        )}
      </View>

      {/* Class Session Control */}
      <View style={styles.sessionControls}>
        {!classSession ? (
          <TouchableOpacity
            style={styles.startClassButton}
            onPress={startClass}
          >
            <Text style={styles.startClassText}>Start Class Session</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.sessionInfo}>
            <Text style={styles.sessionText}>
              Started: {formatTime(classSession.startTime)}
            </Text>
          </View>
        )}
      </View>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.present}</Text>
          <Text style={styles.statLabel}>Present</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.absent}</Text>
          <Text style={styles.statLabel}>Absent</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.late}</Text>
          <Text style={styles.statLabel}>Late</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.unmarked}</Text>
          <Text style={styles.statLabel}>Unmarked</Text>
        </View>
      </View>

      {/* Students List */}
      <FlatList
        data={students}
        keyExtractor={(item) => item.id}
        renderItem={renderStudent}
        style={styles.list}
        showsVerticalScrollIndicator={false}
      />

      {/* Save Button */}
      <TouchableOpacity
        style={[
          styles.saveButton,
          (!classSession || isSyncing) && styles.disabledButton,
        ]}
        onPress={saveAttendance}
        disabled={!classSession || isSyncing}
      >
        <Text style={styles.saveButtonText}>
          {isSyncing
            ? "Syncing to Cloud..."
            : `Save & Sync Attendance ${
                stats.unmarked > 0 ? `(${stats.unmarked} unmarked)` : ""
              }`}
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F5F5",
  },
  header: {
    backgroundColor: "#2E7D32",
    padding: 20,
    alignItems: "center",
  },
  subjectTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "white",
    textAlign: "center",
  },
  subjectDetails: {
    fontSize: 14,
    color: "#C8E6C9",
    textAlign: "center",
    marginTop: 4,
  },
  dateHeader: {
    fontSize: 16,
    color: "#E8F5E9",
    textAlign: "center",
    marginTop: 8,
  },
  syncingText: {
    fontSize: 12,
    color: "#FFD700",
    marginTop: 4,
    fontWeight: "600",
  },
  sessionControls: {
    backgroundColor: "white",
    padding: 16,
    elevation: 2,
  },
  startClassButton: {
    backgroundColor: "#4CAF50",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  startClassText: {
    color: "white",
    fontSize: 18,
    fontWeight: "600",
  },
  sessionInfo: {
    alignItems: "center",
  },
  sessionText: {
    fontSize: 16,
    color: "#333",
  },
  statsContainer: {
    flexDirection: "row",
    backgroundColor: "white",
    paddingVertical: 16,
    justifyContent: "space-around",
    elevation: 2,
  },
  statItem: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  statLabel: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  list: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  studentCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "white",
    padding: 16,
    marginVertical: 6,
    borderRadius: 12,
    elevation: 2,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  studentDetails: {
    fontSize: 14,
    color: "#666",
    marginTop: 2,
  },
  timestampText: {
    fontSize: 12,
    color: "#2E7D32",
    marginTop: 4,
    fontStyle: "italic",
  },
  tapHint: {
    fontSize: 11,
    color: "#999",
    marginTop: 2,
  },
  attendanceButtons: {
    flexDirection: "row",
  },
  statusButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 8,
    borderWidth: 2,
  },
  presentButton: {
    borderColor: "#4CAF50",
    backgroundColor: "#E8F5E8",
  },
  absentButton: {
    borderColor: "#F44336",
    backgroundColor: "#FFEBEE",
  },
  lateButton: {
    borderColor: "#FF9800",
    backgroundColor: "#FFF3E0",
  },
  activeButton: {
    opacity: 1,
    elevation: 3,
    transform: [{ scale: 1.1 }],
  },
  buttonText: {
    color: "#333",
    fontWeight: "bold",
    fontSize: 16,
  },
  saveButton: {
    backgroundColor: "#2E7D32",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    margin: 16,
    elevation: 3,
  },
  disabledButton: {
    backgroundColor: "#AAA",
  },
  saveButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
  },
});
