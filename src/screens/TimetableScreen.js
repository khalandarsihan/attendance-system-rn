// src/screens/TimetableScreen.js - Firebase Version (Fixed - No Duplicates)
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from "react-native";
import FirebaseService from "../services/FirebaseService";

export default function TimetableScreen() {
  const [subjects, setSubjects] = useState([]);
  const [selectedDay, setSelectedDay] = useState("Monday");
  const [refreshing, setRefreshing] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isOnline, setIsOnline] = useState(true);

  const daysOfWeek = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  const facultyColors = {
    KS: "#2196F3",
    MJ: "#4CAF50",
    JM: "#FF9800",
    SH: "#9C27B0",
  };

  // Helper function to ensure time is in HH:MM format
  const padTimeString = (timeStr) => {
    if (!timeStr) return timeStr;

    const parts = timeStr.split(":");
    if (parts.length === 2) {
      const hours = parts[0].padStart(2, "0");
      const minutes = parts[1].padStart(2, "0");
      return `${hours}:${minutes}`;
    }

    return timeStr;
  };

  // Normalize time format function
  const normalizeTimeFormat = (timeString) => {
    if (!timeString) return timeString;

    // Handle different time formats
    let normalizedTime = timeString
      .replace(/\./g, ":") // Convert dots to colons (13.40 -> 13:40)
      .replace(/\s*(AM|PM)\s*$/i, "") // Remove AM/PM
      .trim();

    // Ensure we have the HH:MM-HH:MM format
    if (normalizedTime.includes("-")) {
      const [start, end] = normalizedTime.split("-");
      const normalizedStart = padTimeString(start.trim());
      const normalizedEnd = padTimeString(end.trim());
      return `${normalizedStart}-${normalizedEnd}`;
    }

    return padTimeString(normalizedTime);
  };

  // Convert time to minutes
  const timeToMinutes = (timeString) => {
    const normalizedTime = normalizeTimeFormat(timeString);
    if (!normalizedTime || !normalizedTime.includes("-")) return 0;

    try {
      const [startTime] = normalizedTime.split("-");
      const [hours, minutes] = startTime.split(":").map(Number);

      if (isNaN(hours) || isNaN(minutes)) return 0;

      return hours * 60 + minutes;
    } catch (error) {
      console.log("Error converting time to minutes:", timeString, error);
      return 0;
    }
  };

  // Generate time slots dynamically from subjects + predefined common slots
  const getTimeSlots = () => {
    const predefinedSlots = [
      "06:30-07:10",
      "07:15-07:55",
      "08:00-08:40",
      "09:30-10:10",
      "10:15-10:55",
      "11:00-11:40",
      "11:45-12:25",
      "13:40-14:20",
      "14:25-15:10",
      "15:15-15:55",
      "16:00-16:40",
    ];

    // Get unique time slots from actual subjects (normalized)
    const subjectTimeSlots = [
      ...new Set(subjects.map((subject) => normalizeTimeFormat(subject.time))),
    ].filter(Boolean);

    // Combine both arrays and normalize all slots to ensure proper deduplication
    const combinedSlots = [...predefinedSlots, ...subjectTimeSlots];

    // Normalize all slots and deduplicate based on normalized format
    const normalizedSlots = combinedSlots.map((slot) =>
      normalizeTimeFormat(slot)
    );
    const uniqueSlots = [...new Set(normalizedSlots)];

    // Sort time slots chronologically
    return uniqueSlots.sort((a, b) => {
      const timeA = timeToMinutes(a);
      const timeB = timeToMinutes(b);
      return timeA - timeB;
    });
  };

  const timeSlots = getTimeSlots();

  useEffect(() => {
    loadTimetable();

    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);

    // Subscribe to real-time updates
    const unsubscribe = FirebaseService.subscribeToSubjects((subjectsData) => {
      setSubjects(subjectsData);
    });

    return () => {
      clearInterval(timer);
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    const today = new Date().toLocaleDateString("en", { weekday: "long" });
    if (daysOfWeek.includes(today)) {
      setSelectedDay(today);
    }
  }, []);

  const loadTimetable = async () => {
    setRefreshing(true);
    try {
      const subjectsData = await FirebaseService.getSubjects();
      setSubjects(subjectsData);

      const connected = await FirebaseService.checkConnection();
      setIsOnline(connected);
    } catch (error) {
      console.log("Error loading timetable:", error);
    }
    setRefreshing(false);
  };

  const getSubjectsForSlot = (day, timeSlot) => {
    return subjects.filter((subject) => {
      if (subject.day !== day) return false;

      // Normalize both times for comparison
      const normalizedSubjectTime = normalizeTimeFormat(subject.time);
      const normalizedTimeSlot = normalizeTimeFormat(timeSlot);

      return normalizedSubjectTime === normalizedTimeSlot;
    });
  };

  const isCurrentTimeSlot = (timeSlot) => {
    const normalizedTimeSlot = normalizeTimeFormat(timeSlot);
    if (!normalizedTimeSlot || !normalizedTimeSlot.includes("-")) return false;

    try {
      const [startTime, endTime] = normalizedTimeSlot.split("-");
      const [startHour, startMin] = startTime.split(":").map(Number);
      const [endHour, endMin] = endTime.split(":").map(Number);

      // Check if parsing was successful
      if (
        isNaN(startHour) ||
        isNaN(startMin) ||
        isNaN(endHour) ||
        isNaN(endMin)
      ) {
        return false;
      }

      const now = new Date();
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();

      const slotStart = startHour * 60 + startMin;
      const slotEnd = endHour * 60 + endMin;
      const currentMinutes = currentHour * 60 + currentMin;

      return (
        selectedDay ===
          new Date().toLocaleDateString("en", { weekday: "long" }) &&
        currentMinutes >= slotStart &&
        currentMinutes <= slotEnd
      );
    } catch (error) {
      console.log("Error parsing time slot:", timeSlot, error);
      return false;
    }
  };

  const getUpcomingClasses = () => {
    const today = new Date().toLocaleDateString("en", { weekday: "long" });
    const todaySubjects = subjects.filter((subject) => subject.day === today);

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    return todaySubjects
      .filter((subject) => {
        const subjectStartMinutes = timeToMinutes(subject.time);
        return subjectStartMinutes > currentMinutes;
      })
      .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
      .slice(0, 3);
  };

  const takeAttendanceForSubject = async (subject) => {
    Alert.alert("Take Attendance", `Start attendance for ${subject.name}?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Start",
        onPress: () => {
          Alert.alert(
            "Feature",
            "This would navigate to attendance screen with this subject pre-selected."
          );
        },
      },
    ]);
  };

  const renderTimeSlot = (timeSlot) => {
    const subjectsInSlot = getSubjectsForSlot(selectedDay, timeSlot);
    const isCurrentSlot = isCurrentTimeSlot(timeSlot);

    return (
      <View key={timeSlot} style={styles.timeSlotContainer}>
        <View
          style={[styles.timeColumn, isCurrentSlot && styles.currentTimeColumn]}
        >
          <Text
            style={[styles.timeText, isCurrentSlot && styles.currentTimeText]}
          >
            {timeSlot}
          </Text>
          {isCurrentSlot && <Text style={styles.nowIndicator}>NOW</Text>}
        </View>

        <View style={styles.subjectsColumn}>
          {subjectsInSlot.length > 0 ? (
            subjectsInSlot.map((subject, index) => (
              <TouchableOpacity
                key={`${subject.id}-${index}`}
                style={[
                  styles.subjectCard,
                  {
                    backgroundColor: facultyColors[subject.faculty] + "20",
                    borderLeftColor: facultyColors[subject.faculty],
                    marginBottom: index < subjectsInSlot.length - 1 ? 8 : 0,
                  },
                  isCurrentSlot && styles.currentSubjectCard,
                ]}
                onPress={() => takeAttendanceForSubject(subject)}
              >
                <Text style={styles.subjectName}>{subject.name}</Text>
                <Text
                  style={[
                    styles.facultyName,
                    { color: facultyColors[subject.faculty] },
                  ]}
                >
                  Faculty: {subject.faculty}
                </Text>
                {isCurrentSlot && (
                  <Text style={styles.attendancePrompt}>
                    Tap to take attendance
                  </Text>
                )}
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.freeSlotContainer}>
              <Text style={styles.freeSlot}>Free Period</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  const upcomingClasses = getUpcomingClasses();

  return (
    <SafeAreaView style={styles.container}>
      {/* Firebase Status */}
      <View
        style={[
          styles.statusBar,
          isOnline ? styles.onlineBar : styles.offlineBar,
        ]}
      >
        <Text style={styles.statusText}>
          {isOnline ? "🟢 Firebase Synced" : "🔴 Offline Mode"}
        </Text>
      </View>

      {/* Day Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.daySelector}
        contentContainerStyle={styles.daySelectorContent}
      >
        {daysOfWeek.map((day) => {
          const isToday =
            day === new Date().toLocaleDateString("en", { weekday: "long" });
          return (
            <TouchableOpacity
              key={day}
              style={[
                styles.dayButton,
                selectedDay === day && styles.selectedDayButton,
                isToday && styles.todayButton,
              ]}
              onPress={() => setSelectedDay(day)}
            >
              <Text
                style={[
                  styles.dayButtonText,
                  selectedDay === day && styles.selectedDayButtonText,
                  isToday && styles.todayButtonText,
                ]}
              >
                {day}
              </Text>
              {isToday && <Text style={styles.todayIndicator}>TODAY</Text>}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Upcoming Classes */}
      {selectedDay ===
        new Date().toLocaleDateString("en", { weekday: "long" }) &&
        upcomingClasses.length > 0 && (
          <View style={styles.upcomingSection}>
            <Text style={styles.upcomingTitle}>Upcoming Classes</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {upcomingClasses.map((subject, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.upcomingCard,
                    { borderLeftColor: facultyColors[subject.faculty] },
                  ]}
                  onPress={() => takeAttendanceForSubject(subject)}
                >
                  <Text style={styles.upcomingSubject}>{subject.name}</Text>
                  <Text style={styles.upcomingTime}>{subject.time}</Text>
                  <Text style={styles.upcomingFaculty}>{subject.faculty}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

      {/* Timetable */}
      <ScrollView
        style={styles.timetableContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadTimetable} />
        }
      >
        <View style={styles.timetableHeader}>
          <Text style={styles.timetableTitle}>{selectedDay} Schedule</Text>
          <Text style={styles.currentTimeDisplay}>
            {currentTime.toLocaleTimeString("en-US", {
              hour12: false,
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>

        {timeSlots.map(renderTimeSlot)}

        {/* Faculty Legend */}
        <View style={styles.legendContainer}>
          <Text style={styles.legendTitle}>Faculty Legend</Text>
          <View style={styles.legendGrid}>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: facultyColors.KS },
                ]}
              />
              <Text style={styles.legendText}>
                KS - Khalandar Sihan Saqaufi
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: facultyColors.MJ },
                ]}
              />
              <Text style={styles.legendText}>MJ - Muhammad Jamal Saqaufi</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: facultyColors.JM },
                ]}
              />
              <Text style={styles.legendText}>JM - Jaish Muhammad Saqaufi</Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: facultyColors.SH },
                ]}
              />
              <Text style={styles.legendText}>SH - Muhammad Shakeel Sir</Text>
            </View>
          </View>
        </View>

        {/* Quick Stats */}
        <View style={styles.quickStats}>
          <Text style={styles.quickStatsTitle}>{selectedDay} Summary</Text>
          <Text style={styles.quickStatsText}>
            Total Classes:{" "}
            {subjects.filter((s) => s.day === selectedDay).length}
          </Text>
          <Text style={styles.quickStatsText}>
            Time Slots Shown: {timeSlots.length}
          </Text>
          <Text style={styles.quickStatsText}>
            Faculty Teaching:{" "}
            {
              [
                ...new Set(
                  subjects
                    .filter((s) => s.day === selectedDay)
                    .map((s) => s.faculty)
                ),
              ].length
            }
          </Text>
          <Text style={styles.quickStatsText}>
            Total Subjects in System: {subjects.length}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5" },
  statusBar: { padding: 8, alignItems: "center" },
  onlineBar: { backgroundColor: "#E8F5E9" },
  offlineBar: { backgroundColor: "#FFF3E0" },
  statusText: { fontSize: 12, fontWeight: "600", color: "#333" },
  daySelector: { backgroundColor: "white", paddingVertical: 15, elevation: 2 },
  daySelectorContent: { paddingHorizontal: 16 },
  dayButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginRight: 12,
    borderRadius: 20,
    backgroundColor: "#F5F5F5",
    alignItems: "center",
  },
  selectedDayButton: { backgroundColor: "#2E7D32" },
  todayButton: { borderWidth: 2, borderColor: "#FF9800" },
  dayButtonText: { fontSize: 14, color: "#666", fontWeight: "500" },
  selectedDayButtonText: { color: "white", fontWeight: "600" },
  todayButtonText: { color: "#FF9800", fontWeight: "600" },
  todayIndicator: {
    fontSize: 10,
    color: "#FF9800",
    fontWeight: "bold",
    marginTop: 2,
  },
  upcomingSection: { backgroundColor: "white", padding: 16, elevation: 1 },
  upcomingTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
  },
  upcomingCard: {
    backgroundColor: "#F8F9FA",
    padding: 12,
    borderRadius: 8,
    marginRight: 12,
    borderLeftWidth: 4,
    minWidth: 120,
  },
  upcomingSubject: { fontSize: 14, fontWeight: "600", color: "#333" },
  upcomingTime: { fontSize: 12, color: "#666", marginTop: 2 },
  upcomingFaculty: { fontSize: 12, color: "#2E7D32", marginTop: 2 },
  timetableContainer: { flex: 1 },
  timetableHeader: {
    backgroundColor: "white",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  timetableTitle: { fontSize: 18, fontWeight: "bold", color: "#333" },
  currentTimeDisplay: { fontSize: 16, color: "#2E7D32", fontWeight: "600" },
  timeSlotContainer: {
    flexDirection: "row",
    backgroundColor: "white",
    marginBottom: 1,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  timeColumn: { width: 100, justifyContent: "center", alignItems: "center" },
  currentTimeColumn: { backgroundColor: "#E8F5E9", borderRadius: 8 },
  timeText: { fontSize: 12, color: "#666", fontWeight: "500" },
  currentTimeText: { color: "#2E7D32", fontWeight: "bold" },
  nowIndicator: {
    fontSize: 10,
    color: "#2E7D32",
    fontWeight: "bold",
    marginTop: 2,
  },
  subjectsColumn: {
    flex: 1,
    paddingLeft: 16,
    paddingVertical: 8,
  },
  subjectCard: {
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderLeftWidth: 4,
    borderLeftColor: "transparent",
  },
  currentSubjectCard: {
    backgroundColor: "#E8F5E9",
  },
  freeSlotContainer: {
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  subjectName: { fontSize: 14, fontWeight: "600", color: "#333" },
  facultyName: { fontSize: 12, fontWeight: "500", marginTop: 2 },
  attendancePrompt: {
    fontSize: 12,
    color: "#2E7D32",
    fontStyle: "italic",
    marginTop: 4,
  },
  freeSlot: { fontSize: 14, color: "#999", fontStyle: "italic" },
  legendContainer: {
    backgroundColor: "white",
    margin: 16,
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  legendTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
  },
  legendGrid: { flexDirection: "column" },
  legendItem: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  legendColor: { width: 16, height: 16, borderRadius: 8, marginRight: 12 },
  legendText: { fontSize: 14, color: "#333", flex: 1 },
  quickStats: {
    backgroundColor: "white",
    margin: 16,
    padding: 16,
    borderRadius: 12,
    elevation: 2,
  },
  quickStatsTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  quickStatsText: { fontSize: 14, color: "#666", marginBottom: 4 },
});
