// src/screens/StudentsScreen.js - Complete Firebase Version with Subject Assignment
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  SafeAreaView,
  Modal,
  ScrollView,
  RefreshControl,
} from "react-native";
import FirebaseService from "../services/FirebaseService";

export default function StudentsScreen() {
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [filteredStudents, setFilteredStudents] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedView, setSelectedView] = useState("all"); // all, bySubject
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [newStudent, setNewStudent] = useState({
    name: "",
    rollNumber: "",
    className: "",
    email: "",
    subjects: [], // Array of subject IDs
  });
  const [refreshing, setRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const classOptions = ["Class A", "Class B", "Class C", "General"];

  useEffect(() => {
    loadData();

    // Subscribe to real-time updates
    const unsubscribeStudents = FirebaseService.subscribeToStudents(
      (studentsData) => {
        setStudents(studentsData);
        filterStudents(
          studentsData,
          searchQuery,
          selectedView,
          selectedSubject
        );
      }
    );

    const unsubscribeSubjects = FirebaseService.subscribeToSubjects(
      (subjectsData) => {
        setSubjects(subjectsData);
      }
    );

    return () => {
      if (unsubscribeStudents) unsubscribeStudents();
      if (unsubscribeSubjects) unsubscribeSubjects();
    };
  }, []);

  useEffect(() => {
    filterStudents(students, searchQuery, selectedView, selectedSubject);
  }, [students, searchQuery, selectedView, selectedSubject]);

  const loadData = async () => {
    setRefreshing(true);
    try {
      const [studentsData, subjectsData] = await Promise.all([
        FirebaseService.getStudents(),
        FirebaseService.getSubjects(),
      ]);

      setStudents(studentsData);
      setSubjects(subjectsData);

      const connected = await FirebaseService.checkConnection();
      setIsOnline(connected);

      filterStudents(studentsData, searchQuery, selectedView, selectedSubject);
    } catch (error) {
      console.log("Error loading data:", error);
    }
    setRefreshing(false);
  };

  const filterStudents = (studentsData, query, view, subject) => {
    let filtered = [...studentsData];

    // Filter by search query
    if (query.trim()) {
      const searchTerm = query.toLowerCase();
      filtered = filtered.filter(
        (student) =>
          student.name.toLowerCase().includes(searchTerm) ||
          student.rollNumber.toLowerCase().includes(searchTerm) ||
          student.className.toLowerCase().includes(searchTerm) ||
          (student.email && student.email.toLowerCase().includes(searchTerm))
      );
    }

    // Filter by subject if viewing by subject
    if (view === "bySubject" && subject) {
      filtered = filtered.filter(
        (student) => student.subjects && student.subjects.includes(subject.id)
      );
    }

    setFilteredStudents(filtered);
  };

  const addOrUpdateStudent = async () => {
    if (!newStudent.name.trim() || !newStudent.rollNumber.trim()) {
      Alert.alert("Error", "Please fill in student name and roll number");
      return;
    }

    // Check for duplicate roll number
    const existingStudent = students.find(
      (student) =>
        student.rollNumber === newStudent.rollNumber.trim() &&
        (!selectedStudent || student.id !== selectedStudent.id)
    );

    if (existingStudent) {
      Alert.alert("Error", "A student with this roll number already exists");
      return;
    }

    setIsSyncing(true);

    try {
      let updatedStudents;

      if (selectedStudent) {
        // Update existing student
        updatedStudents = students.map((student) =>
          student.id === selectedStudent.id
            ? {
                ...student,
                name: newStudent.name.trim(),
                rollNumber: newStudent.rollNumber.trim(),
                className: newStudent.className || "General",
                email: newStudent.email.trim(),
                subjects: newStudent.subjects,
                updatedAt: new Date().toISOString(),
              }
            : student
        );
      } else {
        // Add new student
        const student = {
          id: Date.now().toString(),
          name: newStudent.name.trim(),
          rollNumber: newStudent.rollNumber.trim(),
          className: newStudent.className || "General",
          email: newStudent.email.trim(),
          subjects: newStudent.subjects,
          createdAt: new Date().toISOString(),
        };
        updatedStudents = [...students, student];
      }

      // Sync to Firebase
      const result = await FirebaseService.syncStudents(updatedStudents);

      if (result.success) {
        setStudents(updatedStudents);
        resetForm();
        Alert.alert(
          "Success",
          `Student ${
            selectedStudent ? "updated" : "added"
          } and synced to Firebase!`
        );
      } else {
        Alert.alert("Error", "Failed to sync to Firebase");
      }
    } catch (error) {
      Alert.alert(
        "Error",
        `Failed to ${selectedStudent ? "update" : "add"} student`
      );
    }

    setIsSyncing(false);
  };

  const editStudent = (student) => {
    setSelectedStudent(student);
    setNewStudent({
      name: student.name,
      rollNumber: student.rollNumber,
      className: student.className,
      email: student.email || "",
      subjects: student.subjects || [],
    });
    setShowAddModal(true);
  };

  const deleteStudent = async (studentId) => {
    Alert.alert(
      "Confirm Delete",
      "Are you sure you want to delete this student? This will also remove them from all subjects.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsSyncing(true);
            try {
              const updatedStudents = students.filter(
                (s) => s.id !== studentId
              );
              const result = await FirebaseService.syncStudents(
                updatedStudents
              );

              if (result.success) {
                setStudents(updatedStudents);
                Alert.alert(
                  "Success",
                  "Student deleted and synced to Firebase"
                );
              } else {
                Alert.alert("Error", "Failed to sync deletion to Firebase");
              }
            } catch (error) {
              console.log("Error deleting student:", error);
            }
            setIsSyncing(false);
          },
        },
      ]
    );
  };

  const openSubjectAssignment = (student) => {
    setSelectedStudent(student);
    setShowAssignModal(true);
  };

  const toggleSubjectForStudent = (subjectId) => {
    const currentSubjects = selectedStudent.subjects || [];
    const isAssigned = currentSubjects.includes(subjectId);

    let updatedSubjects;
    if (isAssigned) {
      updatedSubjects = currentSubjects.filter((id) => id !== subjectId);
    } else {
      updatedSubjects = [...currentSubjects, subjectId];
    }

    setSelectedStudent({
      ...selectedStudent,
      subjects: updatedSubjects,
    });
  };

  const saveSubjectAssignments = async () => {
    setIsSyncing(true);
    try {
      const updatedStudents = students.map((student) =>
        student.id === selectedStudent.id
          ? {
              ...student,
              subjects: selectedStudent.subjects,
              updatedAt: new Date().toISOString(),
            }
          : student
      );

      const result = await FirebaseService.syncStudents(updatedStudents);

      if (result.success) {
        setStudents(updatedStudents);
        setShowAssignModal(false);
        setSelectedStudent(null);
        Alert.alert("Success", "Subject assignments updated and synced!");
      } else {
        Alert.alert("Error", "Failed to sync to Firebase");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to update subject assignments");
    }
    setIsSyncing(false);
  };

  const resetForm = () => {
    setNewStudent({
      name: "",
      rollNumber: "",
      className: "",
      email: "",
      subjects: [],
    });
    setSelectedStudent(null);
    setShowAddModal(false);
  };

  const getStudentSubjects = (student) => {
    if (!student.subjects || student.subjects.length === 0) return [];
    return subjects.filter((subject) => student.subjects.includes(subject.id));
  };

  const getSubjectStats = () => {
    if (!selectedSubject) return { total: 0, enrolled: 0 };

    const enrolled = students.filter(
      (student) =>
        student.subjects && student.subjects.includes(selectedSubject.id)
    ).length;

    return { total: students.length, enrolled };
  };

  const renderStudent = ({ item }) => {
    const studentSubjects = getStudentSubjects(item);

    return (
      <View style={styles.studentCard}>
        <View style={styles.studentHeader}>
          <View style={styles.studentInfo}>
            <Text style={styles.studentName}>{item.name}</Text>
            <Text style={styles.studentDetails}>
              Roll: {item.rollNumber} • {item.className}
            </Text>
            {item.email && (
              <Text style={styles.studentEmail}>{item.email}</Text>
            )}
            <Text style={styles.subjectCount}>
              Enrolled in {studentSubjects.length} subjects
            </Text>
          </View>
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.assignButton}
              onPress={() => openSubjectAssignment(item)}
            >
              <Text style={styles.assignButtonText}>Subjects</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => editStudent(item)}
            >
              <Text style={styles.editButtonText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => deleteStudent(item.id)}
            >
              <Text style={styles.deleteButtonText}>Del</Text>
            </TouchableOpacity>
          </View>
        </View>

        {studentSubjects.length > 0 && (
          <View style={styles.subjectsContainer}>
            <Text style={styles.subjectsTitle}>Subjects:</Text>
            <View style={styles.subjectTags}>
              {studentSubjects.map((subject) => (
                <View key={subject.id} style={styles.subjectTag}>
                  <Text style={styles.subjectTagText}>
                    {subject.name} ({subject.faculty})
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    );
  };

  const subjectStats = getSubjectStats();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Student Management</Text>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setShowAddModal(true)}
        >
          <Text style={styles.addButtonText}>+ Add Student</Text>
        </TouchableOpacity>
      </View>

      {/* Connection Status */}
      {isSyncing && (
        <View style={styles.syncingBanner}>
          <Text style={styles.syncingText}>⚡ Syncing to Firebase...</Text>
        </View>
      )}

      {/* View Toggle */}
      <View style={styles.viewToggle}>
        <TouchableOpacity
          style={[
            styles.toggleButton,
            selectedView === "all" && styles.activeToggle,
          ]}
          onPress={() => {
            setSelectedView("all");
            setSelectedSubject(null);
          }}
        >
          <Text
            style={[
              styles.toggleText,
              selectedView === "all" && styles.activeToggleText,
            ]}
          >
            All Students ({students.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.toggleButton,
            selectedView === "bySubject" && styles.activeToggle,
          ]}
          onPress={() => setShowSubjectModal(true)}
        >
          <Text
            style={[
              styles.toggleText,
              selectedView === "bySubject" && styles.activeToggleText,
            ]}
          >
            {selectedSubject
              ? `${selectedSubject.name} (${subjectStats.enrolled})`
              : "By Subject"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search students by name, roll number, class..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Students List */}
      <FlatList
        data={filteredStudents}
        keyExtractor={(item) => item.id}
        renderItem={renderStudent}
        style={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={loadData} />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              {searchQuery
                ? "No students found matching your search"
                : "No students added yet"}
            </Text>
          </View>
        }
      />

      {/* Add/Edit Student Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent={true}
        onRequestClose={resetForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {selectedStudent ? "Edit Student" : "Add New Student"}
            </Text>

            <ScrollView>
              <TextInput
                style={styles.input}
                placeholder="Student Name *"
                value={newStudent.name}
                onChangeText={(text) =>
                  setNewStudent({ ...newStudent, name: text })
                }
              />

              <TextInput
                style={styles.input}
                placeholder="Roll Number *"
                value={newStudent.rollNumber}
                onChangeText={(text) =>
                  setNewStudent({ ...newStudent, rollNumber: text })
                }
              />

              <Text style={styles.fieldLabel}>Class</Text>
              <View style={styles.classButtons}>
                {classOptions.map((className) => (
                  <TouchableOpacity
                    key={className}
                    style={[
                      styles.classButton,
                      newStudent.className === className &&
                        styles.selectedClass,
                    ]}
                    onPress={() => setNewStudent({ ...newStudent, className })}
                  >
                    <Text
                      style={[
                        styles.classButtonText,
                        newStudent.className === className &&
                          styles.selectedClassText,
                      ]}
                    >
                      {className}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={styles.input}
                placeholder="Email (optional)"
                value={newStudent.email}
                onChangeText={(text) =>
                  setNewStudent({ ...newStudent, email: text })
                }
                keyboardType="email-address"
              />
            </ScrollView>

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.cancelButton} onPress={resetForm}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, isSyncing && styles.disabledButton]}
                onPress={addOrUpdateStudent}
                disabled={isSyncing}
              >
                <Text style={styles.saveButtonText}>
                  {isSyncing ? "Saving..." : selectedStudent ? "Update" : "Add"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Subject Selection Modal */}
      <Modal
        visible={showSubjectModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowSubjectModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Subject to View</Text>

            <FlatList
              data={subjects}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const enrolledCount = students.filter(
                  (student) =>
                    student.subjects && student.subjects.includes(item.id)
                ).length;

                return (
                  <TouchableOpacity
                    style={styles.subjectOption}
                    onPress={() => {
                      setSelectedSubject(item);
                      setSelectedView("bySubject");
                      setShowSubjectModal(false);
                    }}
                  >
                    <Text style={styles.subjectOptionName}>{item.name}</Text>
                    <Text style={styles.subjectOptionDetails}>
                      Faculty: {item.faculty} • {item.day} • {item.time}
                    </Text>
                    <Text style={styles.subjectOptionCount}>
                      {enrolledCount} students enrolled
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />

            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowSubjectModal(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Subject Assignment Modal */}
      <Modal
        visible={showAssignModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowAssignModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              Assign Subjects to {selectedStudent?.name}
            </Text>

            <FlatList
              data={subjects}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const isAssigned = selectedStudent?.subjects?.includes(item.id);

                return (
                  <TouchableOpacity
                    style={[
                      styles.subjectAssignOption,
                      isAssigned && styles.assignedSubject,
                    ]}
                    onPress={() => toggleSubjectForStudent(item.id)}
                  >
                    <View style={styles.subjectAssignInfo}>
                      <Text style={styles.subjectAssignName}>{item.name}</Text>
                      <Text style={styles.subjectAssignDetails}>
                        Faculty: {item.faculty} • {item.day} • {item.time}
                      </Text>
                    </View>
                    <View style={styles.assignmentStatus}>
                      <Text style={styles.assignmentStatusText}>
                        {isAssigned ? "✓ Enrolled" : "Not Enrolled"}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowAssignModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, isSyncing && styles.disabledButton]}
                onPress={saveSubjectAssignments}
                disabled={isSyncing}
              >
                <Text style={styles.saveButtonText}>
                  {isSyncing ? "Saving..." : "Save Assignments"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F5F5" },
  header: {
    backgroundColor: "#9C27B0",
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 20, fontWeight: "bold", color: "white", flex: 1 },
  addButton: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addButtonText: { color: "white", fontSize: 16, fontWeight: "600" },
  syncingBanner: {
    backgroundColor: "#FF9800",
    padding: 8,
    alignItems: "center",
  },
  syncingText: { color: "white", fontSize: 12, fontWeight: "600" },
  viewToggle: {
    flexDirection: "row",
    backgroundColor: "white",
    margin: 16,
    borderRadius: 8,
    padding: 4,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: "center",
  },
  activeToggle: { backgroundColor: "#9C27B0" },
  toggleText: { fontSize: 14, color: "#666", fontWeight: "500" },
  activeToggleText: { color: "white", fontWeight: "600" },
  searchContainer: { paddingHorizontal: 16, marginBottom: 16 },
  searchInput: {
    backgroundColor: "white",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#DDD",
  },
  list: { flex: 1, paddingHorizontal: 16 },
  studentCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
  studentHeader: { flexDirection: "row", justifyContent: "space-between" },
  studentInfo: { flex: 1 },
  studentName: { fontSize: 16, fontWeight: "600", color: "#333" },
  studentDetails: { fontSize: 14, color: "#666", marginTop: 2 },
  studentEmail: { fontSize: 12, color: "#9C27B0", marginTop: 2 },
  subjectCount: { fontSize: 12, color: "#999", marginTop: 4 },
  actionButtons: { flexDirection: "row" },
  assignButton: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 4,
  },
  assignButtonText: { color: "white", fontSize: 10, fontWeight: "600" },
  editButton: {
    backgroundColor: "#2196F3",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 4,
  },
  editButtonText: { color: "white", fontSize: 10, fontWeight: "600" },
  deleteButton: {
    backgroundColor: "#FF5252",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  deleteButtonText: { color: "white", fontSize: 10, fontWeight: "600" },
  subjectsContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
  },
  subjectsTitle: { fontSize: 12, color: "#666", marginBottom: 8 },
  subjectTags: { flexDirection: "row", flexWrap: "wrap" },
  subjectTag: {
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 8,
    marginBottom: 4,
  },
  subjectTagText: { fontSize: 10, color: "#2E7D32" },
  emptyState: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 32,
    alignItems: "center",
    margin: 16,
  },
  emptyText: { color: "#999", fontSize: 16, textAlign: "center" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 24,
    margin: 20,
    maxHeight: "80%",
    width: "90%",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 20,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#F5F5F5",
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: "#DDD",
  },
  fieldLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  classButtons: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 16,
  },
  classButton: {
    backgroundColor: "#F5F5F5",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#DDD",
  },
  selectedClass: { backgroundColor: "#9C27B0", borderColor: "#9C27B0" },
  classButtonText: { fontSize: 14, color: "#333" },
  selectedClassText: { color: "white" },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 20,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: "#F5F5F5",
    marginRight: 10,
  },
  saveButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: "#9C27B0",
    marginLeft: 10,
  },
  disabledButton: { backgroundColor: "#AAA" },
  cancelButtonText: { color: "#666", fontSize: 16, fontWeight: "600" },
  saveButtonText: { color: "white", fontSize: 16, fontWeight: "600" },
  subjectOption: {
    backgroundColor: "#F5F5F5",
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#9C27B0",
  },
  subjectOptionName: { fontSize: 16, fontWeight: "600", color: "#333" },
  subjectOptionDetails: { fontSize: 14, color: "#666", marginTop: 4 },
  subjectOptionCount: { fontSize: 12, color: "#9C27B0", marginTop: 4 },
  subjectAssignOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F5F5F5",
    padding: 16,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#DDD",
  },
  assignedSubject: {
    backgroundColor: "#E8F5E9",
    borderColor: "#4CAF50",
  },
  subjectAssignInfo: { flex: 1 },
  subjectAssignName: { fontSize: 14, fontWeight: "600", color: "#333" },
  subjectAssignDetails: { fontSize: 12, color: "#666", marginTop: 2 },
  assignmentStatus: { alignItems: "center" },
  assignmentStatusText: { fontSize: 12, color: "#666" },
});
