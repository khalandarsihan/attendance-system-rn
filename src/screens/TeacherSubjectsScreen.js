// src/screens/TeacherSubjectsScreen.js - Firebase Version
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import FirebaseService from "../services/FirebaseService";

export default function TeacherSubjectsScreen({ route, navigation }) {
  const { facultyCode } = route.params;
  const [mySubjects, setMySubjects] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    loadMySubjects();

    // Subscribe to real-time updates
    const unsubscribe = FirebaseService.subscribeToSubjects((subjects) => {
      const facultySubjects = subjects.filter(
        (subject) => subject.faculty === facultyCode
      );
      setMySubjects(facultySubjects);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const loadMySubjects = async () => {
    setRefreshing(true);
    try {
      const subjectsData = await FirebaseService.getSubjects();
      const facultySubjects = subjectsData.filter(
        (subject) => subject.faculty === facultyCode
      );
      setMySubjects(facultySubjects);

      const connected = await FirebaseService.checkConnection();
      setIsOnline(connected);
    } catch (error) {
      console.log("Error loading subjects:", error);
    }
    setRefreshing(false);
  };

  const startClass = (subject) => {
    navigation.navigate("TeacherAttendance", {
      subject,
      faculty: facultyCode,
    });
  };

  const timeToMinutes = (timeString) => {
    if (!timeString || !timeString.includes("-")) return 0;
    const [startTime] = timeString.split("-");
    const [hours, minutes] = startTime.split(":").map(Number);
    return hours * 60 + minutes;
  };

  const getSubjectsByDay = () => {
    const subjectsByDay = {};
    const daysOfWeek = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];

    daysOfWeek.forEach((day) => {
      subjectsByDay[day] = mySubjects
        .filter((subject) => subject.day === day)
        .sort((a, b) => {
          const timeA = timeToMinutes(a.time);
          const timeB = timeToMinutes(b.time);
          return timeA - timeB;
        });
    });

    return subjectsByDay;
  };

  const subjectsByDay = getSubjectsByDay();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Subjects</Text>
        <Text style={styles.subtitle}>Faculty Code: {facultyCode}</Text>
        <Text style={styles.totalCount}>
          Total Subjects: {mySubjects.length}
        </Text>
        <Text
          style={[
            styles.statusText,
            isOnline ? styles.onlineText : styles.offlineText,
          ]}
        >
          {isOnline ? "🟢 Firebase Synced" : "🔴 Offline Mode"}
        </Text>
      </View>

      <FlatList
        data={Object.keys(subjectsByDay)}
        keyExtractor={(item) => item}
        renderItem={({ item: day }) => (
          <View style={styles.daySection}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>{day}</Text>
              <Text style={styles.dayCount}>
                {subjectsByDay[day].length} classes
              </Text>
            </View>
            {subjectsByDay[day].length > 0 ? (
              <View style={styles.subjectsContainer}>
                {subjectsByDay[day].map((subject) => (
                  <TouchableOpacity
                    key={subject.id}
                    style={styles.subjectCard}
                    onPress={() => startClass(subject)}
                  >
                    <View style={styles.timeIndicator}>
                      <Text style={styles.timeText}>{subject.time}</Text>
                    </View>
                    <View style={styles.subjectInfo}>
                      <Text style={styles.subjectName}>{subject.name}</Text>
                      <Text style={styles.subjectDetails}>
                        Faculty: {subject.faculty} • {subject.day}
                      </Text>
                    </View>
                    <View style={styles.actionSection}>
                      <Text style={styles.actionText}>Take Attendance</Text>
                      <Text style={styles.arrowText}>→</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyDay}>
                <Text style={styles.emptyText}>No classes scheduled</Text>
              </View>
            )}
          </View>
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadMySubjects} />
        }
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5" },
  header: { backgroundColor: "#2E7D32", padding: 20, alignItems: "center" },
  title: { fontSize: 20, fontWeight: "bold", color: "white" },
  subtitle: { fontSize: 14, color: "#C8E6C9", marginTop: 4 },
  totalCount: { fontSize: 12, color: "#A5D6A7", marginTop: 4 },
  statusText: { fontSize: 12, marginTop: 8, fontWeight: "600" },
  onlineText: { color: "#4CAF50" },
  offlineText: { color: "#FF5722" },
  daySection: { margin: 16 },
  dayHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  dayTitle: { fontSize: 16, fontWeight: "600", color: "#2E7D32" },
  dayCount: { fontSize: 14, color: "#666" },
  subjectsContainer: {
    backgroundColor: "white",
    borderRadius: 12,
    elevation: 2,
    overflow: "hidden",
  },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  timeIndicator: {
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 16,
    minWidth: 80,
    alignItems: "center",
  },
  timeText: { fontSize: 12, fontWeight: "600", color: "#2E7D32" },
  subjectInfo: { flex: 1 },
  subjectName: { fontSize: 16, fontWeight: "600", color: "#333" },
  subjectDetails: { fontSize: 12, color: "#666", marginTop: 4 },
  actionSection: { alignItems: "center", paddingLeft: 16 },
  actionText: {
    fontSize: 12,
    color: "#2E7D32",
    marginBottom: 4,
    fontWeight: "500",
  },
  arrowText: { fontSize: 18, color: "#2E7D32", fontWeight: "bold" },
  emptyDay: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    elevation: 1,
  },
  emptyText: { color: "#999", fontStyle: "italic" },
});
