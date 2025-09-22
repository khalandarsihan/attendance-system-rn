// src/screens/BulkImportScreen.js - Enhanced with Subject Assignment Support
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import FirebaseService from "../services/FirebaseService";

export default function BulkImportScreen({ navigation }) {
  const [importType, setImportType] = useState("subjects");
  const [textData, setTextData] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [subjects, setSubjects] = useState([]);

  useEffect(() => {
    loadSubjects();
  }, []);

  const loadSubjects = async () => {
    try {
      const subjectsData = await FirebaseService.getSubjects();
      setSubjects(subjectsData);
    } catch (error) {
      console.log("Error loading subjects:", error);
    }
  };

  const sampleData = {
    subjects: `JALALYN,MJ,Monday,6:30-7:10
PHYSICS,SH,Monday,7:15-7:55
URDU SPOKEN,JM,Monday,8:00-8:40
R. SWALIHEEN,KS,Monday,9:30-10:10
ALFIYA,MJ,Monday,10:15-10:55
MATHS,SH,Monday,11:00-11:40
B-HINDI,JM,Monday,11:45-12:25
PU ISLAMIC SHF,KS,Monday,13:40-14:20
MANTHIQ,MJ,Monday,14:25-15:10
C-THINKING,SH,Monday,15:15-15:55
IIT-STATS,KS,Monday,16:00-16:40`,
    students: `Ahmed Ali,ST001,Class A,ahmed.ali@email.com
Fatima Khan,ST002,Class A,fatima.khan@email.com
Hassan Sheikh,ST003,Class B,hassan.sheikh@email.com
Aisha Rahman,ST004,Class B,aisha.rahman@email.com
Omar Abdullah,ST005,Class A,omar.abdullah@email.com
Zara Malik,ST006,Class A,zara.malik@email.com
Ali Hassan,ST007,Class B,ali.hassan@email.com
Maryam Ahmed,ST008,Class B,maryam.ahmed@email.com
Yusuf Ibrahim,ST009,Class A,yusuf.ibrahim@email.com
Khadija Salman,ST010,Class B,khadija.salman@email.com`,
    studentsWithSubjects: `Ahmed Ali,ST001,Class A,ahmed.ali@email.com,PHYSICS|MATHS|URDU SPOKEN
Fatima Khan,ST002,Class A,fatima.khan@email.com,PHYSICS|MATHS|B-HINDI
Hassan Sheikh,ST003,Class B,hassan.sheikh@email.com,JALALYN|R. SWALIHEEN|ALFIYA
Aisha Rahman,ST004,Class B,aisha.rahman@email.com,PHYSICS|MATHS|URDU SPOKEN|B-HINDI
Omar Abdullah,ST005,Class A,omar.abdullah@email.com,JALALYN|ALFIYA|MANTHIQ
Zara Malik,ST006,Class A,zara.malik@email.com,PHYSICS|MATHS|C-THINKING
Ali Hassan,ST007,Class B,ali.hassan@email.com,R. SWALIHEEN|PU ISLAMIC SHF|IIT-STATS
Maryam Ahmed,ST008,Class B,maryam.ahmed@email.com,JALALYN|ALFIYA|MANTHIQ|B-HINDI
Yusuf Ibrahim,ST009,Class A,yusuf.ibrahim@email.com,PHYSICS|MATHS|C-THINKING|IIT-STATS
Khadija Salman,ST010,Class B,khadija.salman@email.com,URDU SPOKEN|R. SWALIHEEN|PU ISLAMIC SHF`,
  };

  const loadSampleData = () => {
    setTextData(sampleData[importType]);
  };

  const getSubjectIdByName = (subjectName) => {
    const subject = subjects.find(
      (s) => s.name.trim().toUpperCase() === subjectName.trim().toUpperCase()
    );
    return subject ? subject.id : null;
  };

  const processImport = async () => {
    if (!textData.trim()) {
      Alert.alert("Error", "Please enter data to import");
      return;
    }

    setIsLoading(true);

    try {
      const lines = textData.trim().split("\n");
      let processedData = [];
      let existingData = [];
      let errors = [];

      if (importType === "subjects") {
        // Get existing subjects from Firebase
        existingData = await FirebaseService.getSubjects();

        lines.forEach((line, index) => {
          const parts = line.split(",").map((item) => item.trim());
          if (parts.length >= 2) {
            const [name, faculty, day, time] = parts;
            processedData.push({
              id: Date.now().toString() + index,
              name,
              faculty,
              day: day || "Monday",
              time: time || "9:00-10:00",
              createdAt: new Date().toISOString(),
            });
          } else {
            errors.push(`Line ${index + 1}: Invalid format`);
          }
        });

        const allSubjects = [...existingData, ...processedData];

        // Sync to Firebase
        const result = await FirebaseService.syncSubjects(allSubjects);

        if (result.success) {
          // Update local subjects state
          setSubjects(allSubjects);

          Alert.alert(
            "Success",
            `Successfully imported and synced ${
              processedData.length
            } subjects to Firebase!${
              errors.length > 0 ? `\n\nErrors: ${errors.length}` : ""
            }`,
            [
              {
                text: "OK",
                onPress: () => {
                  setTextData("");
                  if (errors.length === 0) navigation.goBack();
                },
              },
            ]
          );
        } else {
          throw new Error("Firebase sync failed");
        }
      } else if (importType === "students") {
        // Get existing students from Firebase
        existingData = await FirebaseService.getStudents();

        lines.forEach((line, index) => {
          const parts = line.split(",").map((item) => item.trim());
          if (parts.length >= 2) {
            const [name, rollNumber, className, email] = parts;
            processedData.push({
              id: Date.now().toString() + index,
              name,
              rollNumber,
              className: className || "General",
              email: email || "",
              subjects: [], // Empty subjects array for basic student import
              createdAt: new Date().toISOString(),
            });
          } else {
            errors.push(`Line ${index + 1}: Invalid format`);
          }
        });

        const allStudents = [...existingData, ...processedData];

        // Sync to Firebase
        const result = await FirebaseService.syncStudents(allStudents);

        if (result.success) {
          Alert.alert(
            "Success",
            `Successfully imported and synced ${
              processedData.length
            } students to Firebase!${
              errors.length > 0 ? `\n\nErrors: ${errors.length}` : ""
            }`,
            [
              {
                text: "OK",
                onPress: () => {
                  setTextData("");
                  if (errors.length === 0) navigation.goBack();
                },
              },
            ]
          );
        } else {
          throw new Error("Firebase sync failed");
        }
      } else if (importType === "studentsWithSubjects") {
        // Import students with subject assignments
        existingData = await FirebaseService.getStudents();

        lines.forEach((line, index) => {
          const parts = line.split(",").map((item) => item.trim());
          if (parts.length >= 4) {
            const [name, rollNumber, className, email, subjectNames] = parts;

            // Parse subject assignments
            let subjectIds = [];
            if (subjectNames) {
              const subjectNameList = subjectNames
                .split("|")
                .map((s) => s.trim());
              subjectIds = subjectNameList
                .map((subjectName) => getSubjectIdByName(subjectName))
                .filter((id) => id !== null);

              // Track missing subjects
              const missingSubjects = subjectNameList.filter(
                (subjectName) => !getSubjectIdByName(subjectName)
              );

              if (missingSubjects.length > 0) {
                errors.push(
                  `Line ${index + 1}: Missing subjects - ${missingSubjects.join(
                    ", "
                  )}`
                );
              }
            }

            processedData.push({
              id: Date.now().toString() + index,
              name,
              rollNumber,
              className: className || "General",
              email: email || "",
              subjects: subjectIds,
              createdAt: new Date().toISOString(),
            });
          } else {
            errors.push(
              `Line ${
                index + 1
              }: Invalid format - need at least name, roll, class, email`
            );
          }
        });

        const allStudents = [...existingData, ...processedData];

        // Sync to Firebase
        const result = await FirebaseService.syncStudents(allStudents);

        if (result.success) {
          Alert.alert(
            "Success",
            `Successfully imported ${
              processedData.length
            } students with subject assignments!${
              errors.length > 0
                ? `\n\nWarnings: ${errors.length} (check console for details)`
                : ""
            }`,
            [
              {
                text: "OK",
                onPress: () => {
                  setTextData("");
                  if (errors.length === 0) navigation.goBack();
                },
              },
            ]
          );

          if (errors.length > 0) {
            console.log("Import warnings:", errors);
          }
        } else {
          throw new Error("Firebase sync failed");
        }
      }
    } catch (error) {
      Alert.alert(
        "Error",
        "Failed to import and sync data. Please check your internet connection and try again.",
        [{ text: "OK" }]
      );
      console.log("Import error:", error);
    }

    setIsLoading(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <Text style={styles.title}>Bulk Import Data</Text>
        <Text style={styles.subtitle}>
          Import data - syncs automatically to all devices via Firebase
        </Text>

        {/* Import Type Selection */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Select Import Type</Text>

          <TouchableOpacity
            style={[
              styles.typeButton,
              importType === "subjects" && styles.selectedType,
            ]}
            onPress={() => setImportType("subjects")}
          >
            <Text
              style={[
                styles.typeText,
                importType === "subjects" && styles.selectedTypeText,
              ]}
            >
              📚 Subjects & Faculty
            </Text>
            <Text style={styles.typeDescription}>
              Import subjects with faculty assignments
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeButton,
              importType === "students" && styles.selectedType,
            ]}
            onPress={() => setImportType("students")}
          >
            <Text
              style={[
                styles.typeText,
                importType === "students" && styles.selectedTypeText,
              ]}
            >
              👥 Students Only
            </Text>
            <Text style={styles.typeDescription}>
              Import students without subject assignments
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeButton,
              importType === "studentsWithSubjects" && styles.selectedType,
            ]}
            onPress={() => setImportType("studentsWithSubjects")}
          >
            <Text
              style={[
                styles.typeText,
                importType === "studentsWithSubjects" &&
                  styles.selectedTypeText,
              ]}
            >
              👥📚 Students + Subjects
            </Text>
            <Text style={styles.typeDescription}>
              Import students with subject enrollments
            </Text>
          </TouchableOpacity>
        </View>

        {/* Format Instructions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Format Instructions</Text>
          <View style={styles.formatBox}>
            {importType === "subjects" ? (
              <Text style={styles.formatText}>
                Format: Subject Name, Faculty Code, Day, Time{"\n"}
                Example: PHYSICS,SH,Monday,7:15-7:55
              </Text>
            ) : importType === "students" ? (
              <Text style={styles.formatText}>
                Format: Name, Roll Number, Class, Email{"\n"}
                Example: Ahmed Ali,ST001,Class A,ahmed@email.com
              </Text>
            ) : (
              <Text style={styles.formatText}>
                Format: Name, Roll, Class, Email, Subjects{"\n"}
                Example: Ahmed Ali,ST001,Class A,ahmed@email.com,PHYSICS|MATHS
                {"\n"}
                Note: Subjects separated by | (pipe symbol)
              </Text>
            )}
          </View>
        </View>

        {/* Subject Prerequisites Warning */}
        {importType === "studentsWithSubjects" && subjects.length === 0 && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              ⚠️ No subjects found! Please import subjects first before
              importing students with subject assignments.
            </Text>
          </View>
        )}

        {/* Available Subjects Info */}
        {importType === "studentsWithSubjects" && subjects.length > 0 && (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>
              Available Subjects ({subjects.length}):
            </Text>
            <Text style={styles.infoText}>
              {subjects.map((s) => s.name).join(", ")}
            </Text>
          </View>
        )}

        {/* Sample Data Button */}
        <TouchableOpacity style={styles.sampleButton} onPress={loadSampleData}>
          <Text style={styles.sampleButtonText}>
            📋 Load TechEthica Sample Data
          </Text>
        </TouchableOpacity>

        {/* Text Input */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Paste Your Data</Text>
          <TextInput
            style={styles.textInput}
            value={textData}
            onChangeText={setTextData}
            placeholder={`Enter ${importType} data here, one per line...`}
            multiline
            textAlignVertical="top"
          />
        </View>

        {/* Import Button */}
        <TouchableOpacity
          style={[
            styles.importButton,
            isLoading && styles.disabledButton,
            importType === "studentsWithSubjects" &&
              subjects.length === 0 &&
              styles.disabledButton,
          ]}
          onPress={processImport}
          disabled={
            isLoading ||
            (importType === "studentsWithSubjects" && subjects.length === 0)
          }
        >
          <Text style={styles.importButtonText}>
            {isLoading
              ? "Importing & Syncing..."
              : `Import & Sync ${
                  importType === "subjects"
                    ? "Subjects"
                    : importType === "students"
                    ? "Students"
                    : "Students with Subjects"
                }`}
          </Text>
        </TouchableOpacity>

        {/* Guidelines */}
        <View style={styles.guidelines}>
          <Text style={styles.guidelineTitle}>Import Guidelines:</Text>
          <Text style={styles.guidelineText}>
            • Data syncs automatically to Firebase cloud
          </Text>
          <Text style={styles.guidelineText}>
            • All devices will see imported data immediately
          </Text>
          <Text style={styles.guidelineText}>
            • Works offline, syncs when connected
          </Text>
          <Text style={styles.guidelineText}>
            • Faculty codes: KS, MJ, JM, SH
          </Text>
          <Text style={styles.guidelineText}>
            • For students+subjects: Import subjects first
          </Text>
          <Text style={styles.guidelineText}>
            • Subject names must match exactly (case-insensitive)
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F5F5",
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#2E7D32",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 12,
  },
  typeButton: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#DDD",
  },
  selectedType: {
    backgroundColor: "#2E7D32",
    borderColor: "#2E7D32",
  },
  typeText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "600",
  },
  selectedTypeText: {
    color: "white",
  },
  typeDescription: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  formatBox: {
    backgroundColor: "#E8F5E9",
    padding: 16,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#2E7D32",
  },
  formatText: {
    fontSize: 14,
    color: "#2E7D32",
    fontFamily: "monospace",
  },
  warningBox: {
    backgroundColor: "#FFF3E0",
    padding: 16,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#FF9800",
    marginBottom: 16,
  },
  warningText: {
    fontSize: 14,
    color: "#E65100",
    fontWeight: "500",
  },
  infoBox: {
    backgroundColor: "#E3F2FD",
    padding: 16,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: "#2196F3",
    marginBottom: 16,
  },
  infoTitle: {
    fontSize: 14,
    color: "#1976D2",
    fontWeight: "600",
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: "#1976D2",
  },
  sampleButton: {
    backgroundColor: "#FF9800",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 24,
  },
  sampleButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  textInput: {
    backgroundColor: "white",
    borderRadius: 8,
    padding: 16,
    minHeight: 200,
    borderWidth: 1,
    borderColor: "#DDD",
    fontSize: 14,
    fontFamily: "monospace",
  },
  importButton: {
    backgroundColor: "#2E7D32",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 24,
  },
  disabledButton: {
    backgroundColor: "#AAA",
  },
  importButtonText: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
  },
  guidelines: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
  },
  guidelineTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  guidelineText: {
    fontSize: 14,
    color: "#666",
    marginBottom: 4,
  },
});
