"use strict";

const gradePoints = Object.freeze({
  AA: 10,
  AB: 9,
  BB: 8,
  BC: 7,
  CC: 6,
  CD: 5,
  DD: 4,
  FF: 0,
});
const gradeDescriptions = Object.freeze({
  AA: "Outstanding",
  AB: "Excellent",
  BB: "Very Good",
  BC: "Good",
  CC: "Satisfactory",
  CD: "Average",
  DD: "Pass",
  FF: "Not Qualified",
});
const semesterLimit = 12;
const courseLimit = 50;
const storageKey = "gradewise.sharad-institute.semesters.v1";

let editingSemester = null;
let semesterRecords = [];
let localStore = null;
let persistenceReady = true;
let nextCourseNumber = 0;

function setMessage(id, message = "") {
  document.getElementById(id).textContent = message;
}

function formatCredits(value) {
  return Number(value.toPrecision(12)).toString();
}

function readCount(inputId, min, max, label) {
  const input = document.getElementById(inputId);
  const count = input.valueAsNumber;
  if (!Number.isInteger(count) || count < min || count > max) {
    setMessage("sgpaMessage", `Enter a whole number of ${label} from ${min} to ${max}.`);
    input.focus();
    return null;
  }
  setMessage("sgpaMessage");
  return count;
}

function isValidCourse(course) {
  return course && Number.isFinite(course.credits) && course.credits > 0 &&
    typeof course.grade === "string" && Object.hasOwn(gradePoints, course.grade);
}

function isValidRecord(record) {
  return record && Number.isInteger(record.semester) && record.semester >= 1 &&
    record.semester <= semesterLimit && Array.isArray(record.courses) &&
    record.courses.length > 0 && record.courses.length <= courseLimit &&
    record.courses.every(isValidCourse);
}

function loadSemesterRecords() {
  try {
    localStore = window.localStorage;
    const saved = localStore.getItem(storageKey);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    if (parsed?.version !== 1 || !Array.isArray(parsed.semesters) ||
      !parsed.semesters.every(isValidRecord) ||
      new Set(parsed.semesters.map((record) => record.semester)).size !== parsed.semesters.length) {
      persistenceReady = false;
      setMessage("storageMessage", "Saved records could not be validated. Existing browser data was left untouched.");
      return [];
    }
    return parsed.semesters.sort((a, b) => a.semester - b.semester);
  } catch {
    persistenceReady = false;
    setMessage("storageMessage", "Browser storage is unavailable. Records created in this session may not persist.");
    return [];
  }
}

function persistSemesterRecords() {
  if (!persistenceReady || !localStore) return false;
  try {
    localStore.setItem(storageKey, JSON.stringify({ version: 1, semesters: semesterRecords }));
    setMessage("storageMessage", "Saved records stay in this browser on this device.");
    return true;
  } catch {
    persistenceReady = false;
    setMessage("storageMessage", "Could not save to browser storage. These changes will last only for this session.");
    return false;
  }
}

function calculateCourseTotals(courses) {
  let totalCredits = 0;
  let totalWeightedPoints = 0;
  for (const course of courses) {
    totalCredits += course.credits;
    totalWeightedPoints += course.credits * gradePoints[course.grade];
  }
  return { totalCredits, totalWeightedPoints, sgpa: totalWeightedPoints / totalCredits };
}

function calculateCumulativeTotals(records) {
  let eligibleCredits = 0;
  let eligibleWeightedPoints = 0;
  let eligibleCourseCount = 0;
  for (const record of records) {
    for (const course of record.courses) {
      const points = gradePoints[course.grade];
      if (points >= 4) {
        eligibleCredits += course.credits;
        eligibleWeightedPoints += course.credits * points;
        eligibleCourseCount += 1;
      }
    }
  }
  return { eligibleCredits, eligibleWeightedPoints, eligibleCourseCount };
}

function resetSgpaResult() {
  document.getElementById("totalCredits").textContent = "0";
  document.getElementById("totalCourses").textContent = "0";
  document.getElementById("totalWeightedPoints").textContent = "0.00";
  document.getElementById("sgpaResult").textContent = "0.00";
  document.getElementById("sgpaSummary").textContent = "Generate course rows to calculate this semester.";
}

function renderGradeOptions(selectedGrade = "") {
  const options = Object.entries(gradePoints).map(([grade, points]) =>
    `<option value="${grade}"${selectedGrade === grade ? " selected" : ""}>${grade} — ${gradeDescriptions[grade]} (${points} points)</option>`
  );
  return `<option value=""${selectedGrade ? "" : " selected"}>Choose grade</option>${options.join("")}`;
}

function renderCourseRow(number, course = {}) {
  return `<div class="course-row" data-course-row role="group" aria-label="Course ${number}">
    <span class="course-number" aria-hidden="true">${number}</span>
    <div class="field-group">
      <label for="courseCredits${number}">Credits</label>
      <input id="courseCredits${number}" class="form-control credits" type="number" min="0.000001" step="any" inputmode="decimal"${course.credits == null ? "" : ` value="${course.credits}"`} required />
    </div>
    <div class="field-group">
      <label for="courseGrade${number}">Grade</label>
      <select id="courseGrade${number}" class="form-select grade" required>${renderGradeOptions(course.grade)}</select>
    </div>
    <button class="remove-course" type="button" aria-label="Remove course ${number}" title="Remove course">Remove</button>
  </div>`;
}

function updateCourseRows() {
  const rows = [...document.querySelectorAll("[data-course-row]")];
  rows.forEach((row, index) => {
    const number = index + 1;
    row.querySelector(".course-number").textContent = number;
    row.querySelector("label[for^='courseCredits']").htmlFor = `courseCredits${number}`;
    row.querySelector(".credits").id = `courseCredits${number}`;
    row.querySelector(".credits").setAttribute("aria-label", `Course ${number} credits`);
    row.querySelector("label[for^='courseGrade']").htmlFor = `courseGrade${number}`;
    row.querySelector(".grade").id = `courseGrade${number}`;
    row.querySelector(".grade").setAttribute("aria-label", `Course ${number} grade`);
    row.querySelector(".remove-course").setAttribute("aria-label", `Remove course ${number}`);
    row.querySelector(".remove-course").disabled = rows.length === 1;
  });
  document.getElementById("courseCount").value = rows.length || "";
  document.getElementById("courseActions").hidden = rows.length === 0;
}

function clearEntryForm() {
  editingSemester = null;
  document.getElementById("coursesContainer").innerHTML = "";
  document.getElementById("courseCount").value = "";
  document.getElementById("saveSemesterBtn").textContent = "Save semester";
  setMessage("editingMessage");
  setMessage("sgpaMessage");
  updateCourseRows();
  resetSgpaResult();
}

function renderSavedSemesters() {
  const container = document.getElementById("savedSemesters");
  document.getElementById("savedSemesterCount").textContent = `${semesterRecords.length} saved`;
  if (semesterRecords.length === 0) {
    container.innerHTML = '<p class="empty-state">No semester records yet. Save a semester to calculate CGPA.</p>';
    return;
  }

  container.innerHTML = semesterRecords.map((record) => {
    const totals = calculateCourseTotals(record.courses);
    return `<article class="saved-semester-card" aria-label="Saved Semester ${record.semester}">
      <div class="saved-semester-info">
        <h3>Semester ${record.semester}</h3>
        <p>SGPA <strong>${totals.sgpa.toFixed(2)}</strong> <span aria-hidden="true">·</span> ${record.courses.length} courses <span aria-hidden="true">·</span> ${formatCredits(totals.totalCredits)} credits</p>
      </div>
      <div class="saved-semester-actions">
        <button class="btn btn-soft" type="button" data-edit-semester="${record.semester}">Edit</button>
        <button class="btn btn-delete" type="button" data-delete-semester="${record.semester}">Delete</button>
      </div>
    </article>`;
  }).join("");
}

function renderCumulativeResults() {
  const { eligibleCredits, eligibleWeightedPoints, eligibleCourseCount } = calculateCumulativeTotals(semesterRecords);
  document.getElementById("semesterTotal").textContent = String(semesterRecords.length);
  document.getElementById("eligibleCredits").textContent = formatCredits(eligibleCredits);
  document.getElementById("eligibleCourseCount").textContent = String(eligibleCourseCount);
  document.getElementById("eligibleWeightedPoints").textContent = eligibleWeightedPoints.toFixed(2);

  if (eligibleCredits === 0) {
    document.getElementById("cgpaResult").textContent = "—";
    document.getElementById("percentageResult").textContent = "—";
    document.getElementById("cgpaSummary").textContent = semesterRecords.length
      ? "No eligible courses yet. CGPA requires courses with grade points of 4 or more."
      : "Save semester course records to calculate CGPA.";
    return;
  }

  const cgpa = eligibleWeightedPoints / eligibleCredits;
  const displayedCgpa = Number(cgpa.toFixed(2));
  document.getElementById("cgpaResult").textContent = displayedCgpa.toFixed(2);
  document.getElementById("percentageResult").textContent = `${(displayedCgpa * 10).toFixed(2)}%`;
  document.getElementById("cgpaSummary").textContent = `${eligibleWeightedPoints.toFixed(2)} eligible weighted grade points ÷ ${formatCredits(eligibleCredits)} eligible credits = ${displayedCgpa.toFixed(2)}.`;
}

function displaySgpa(totals, courses) {
  const parts = courses.map((course) => `${course.credits} × ${gradePoints[course.grade]}`);
  document.getElementById("totalCredits").textContent = formatCredits(totals.totalCredits);
  document.getElementById("totalCourses").textContent = String(courses.length);
  document.getElementById("totalWeightedPoints").textContent = totals.totalWeightedPoints.toFixed(2);
  document.getElementById("sgpaResult").textContent = totals.sgpa.toFixed(2);
  document.getElementById("sgpaSummary").textContent = `(${parts.join(" + ")}) ÷ ${formatCredits(totals.totalCredits)} credits = ${totals.sgpa.toFixed(2)}.`;
}

function calculateQuickEstimate() {
  const previousCgpaInput = document.getElementById("previousCgpa");
  const newSgpaInput = document.getElementById("newSemesterSgpa");
  const values = [previousCgpaInput, newSgpaInput];
  const labels = ["previous CGPA", "new semester SGPA"];

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index].valueAsNumber;
    if (!Number.isFinite(value) || value < 0 || value > 10) {
      setMessage("quickEstimateMessage", `Enter a ${labels[index]} from 0 to 10.`);
      values[index].focus();
      document.getElementById("quickEstimateResult").textContent = "—";
      return;
    }
  }

  const estimate = (previousCgpaInput.valueAsNumber + newSgpaInput.valueAsNumber) / 2;
  document.getElementById("quickEstimateResult").textContent = `Estimated CGPA: ${estimate.toFixed(2)}`;
  setMessage("quickEstimateMessage");
}

function clearQuickEstimate() {
  document.getElementById("quickEstimateResult").textContent = "—";
  setMessage("quickEstimateMessage");
}

function readCourseRows() {
  const rows = [...document.querySelectorAll("[data-course-row]")];
  if (rows.length === 0) {
    setMessage("sgpaMessage", "Generate course rows before calculating or saving SGPA.");
    return null;
  }

  const courses = [];
  for (let index = 0; index < rows.length; index += 1) {
    const creditsInput = rows[index].querySelector(".credits");
    const gradeInput = rows[index].querySelector(".grade");
    const credits = creditsInput.valueAsNumber;
    const grade = gradeInput.value;
    if (!Number.isFinite(credits) || credits <= 0) {
      setMessage("sgpaMessage", `Enter credits greater than 0 for Course ${index + 1}.`);
      creditsInput.focus();
      return null;
    }
    if (!Object.hasOwn(gradePoints, grade)) {
      setMessage("sgpaMessage", `Choose a valid grade for Course ${index + 1}.`);
      gradeInput.focus();
      return null;
    }
    courses.push({ credits, grade });
  }
  return courses;
}

function loadRecordForEditing(semester) {
  const record = semesterRecords.find((item) => item.semester === semester);
  if (!record) return;
  editingSemester = semester;
  document.getElementById("semesterSelect").value = String(semester);
  const container = document.getElementById("coursesContainer");
  container.innerHTML = record.courses.map((course, index) => renderCourseRow(index + 1, course)).join("");
  nextCourseNumber = record.courses.length;
  updateCourseRows();
  document.getElementById("saveSemesterBtn").textContent = "Update semester";
  setMessage("editingMessage", `Editing saved Semester ${semester}. Save your changes to update this record.`);
  setMessage("sgpaMessage");
  displaySgpa(calculateCourseTotals(record.courses), record.courses);
}

function deleteSavedSemester(semester) {
  const recordIndex = semesterRecords.findIndex((record) => record.semester === semester);
  if (recordIndex === -1) return;
  const confirmed = window.confirm(`Delete saved data for Semester ${semester}? This cannot be undone.`);
  if (!confirmed) return;

  semesterRecords.splice(recordIndex, 1);
  const persisted = persistSemesterRecords();
  renderSavedSemesters();
  renderCumulativeResults();
  if (editingSemester === semester) clearEntryForm();
  setMessage("editingMessage", persisted
    ? `Semester ${semester} deleted successfully.`
    : `Semester ${semester} was removed for this session, but browser storage could not save the change.`);
}

document.getElementById("generateCoursesBtn").addEventListener("click", () => {
  const semester = Number(document.getElementById("semesterSelect").value);
  const existing = semesterRecords.some((record) => record.semester === semester);
  if (existing && editingSemester !== semester) {
    setMessage("sgpaMessage", `Semester ${semester} already has a saved record. Use Edit in the semester list to change it.`);
    return;
  }

  const keepEditing = editingSemester === semester;
  const count = readCount("courseCount", 1, courseLimit, "courses");
  if (count === null) return;
  const container = document.getElementById("coursesContainer");
  container.innerHTML = Array.from({ length: count }, (_, index) => renderCourseRow(index + 1)).join("");
  nextCourseNumber = count;
  editingSemester = keepEditing ? semester : null;
  document.getElementById("saveSemesterBtn").textContent = keepEditing ? "Update semester" : "Save semester";
  setMessage("editingMessage", keepEditing ? `Editing saved Semester ${semester}. Save your changes to update this record.` : "");
  updateCourseRows();
  resetSgpaResult();
});

document.getElementById("semesterSelect").addEventListener("change", () => {
  clearEntryForm();
  const semester = Number(document.getElementById("semesterSelect").value);
  if (semesterRecords.some((record) => record.semester === semester)) {
    setMessage("editingMessage", `Semester ${semester} is already saved. Use Edit in the semester list to load it.`);
  }
});

document.getElementById("addCourseBtn").addEventListener("click", () => {
  const container = document.getElementById("coursesContainer");
  const rowCount = container.querySelectorAll("[data-course-row]").length;
  if (rowCount >= courseLimit) {
    setMessage("sgpaMessage", `You can add up to ${courseLimit} courses.`);
    return;
  }
  nextCourseNumber += 1;
  container.insertAdjacentHTML("beforeend", renderCourseRow(nextCourseNumber));
  updateCourseRows();
  resetSgpaResult();
  setMessage("sgpaMessage");
});

document.getElementById("coursesContainer").addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-course");
  if (!removeButton || removeButton.disabled) return;
  removeButton.closest("[data-course-row]").remove();
  updateCourseRows();
  resetSgpaResult();
  setMessage("sgpaMessage");
});
document.getElementById("coursesContainer").addEventListener("input", (event) => {
  if (event.target.matches(".credits")) resetSgpaResult();
});
document.getElementById("coursesContainer").addEventListener("change", (event) => {
  if (event.target.matches(".grade")) resetSgpaResult();
});

document.getElementById("calculateSgpaBtn").addEventListener("click", () => {
  const courses = readCourseRows();
  if (!courses) return;
  setMessage("sgpaMessage");
  displaySgpa(calculateCourseTotals(courses), courses);
});

document.getElementById("calculateEstimateBtn").addEventListener("click", calculateQuickEstimate);
document.getElementById("previousCgpa").addEventListener("input", clearQuickEstimate);
document.getElementById("newSemesterSgpa").addEventListener("input", clearQuickEstimate);

document.getElementById("saveSemesterBtn").addEventListener("click", () => {
  const semester = Number(document.getElementById("semesterSelect").value);
  const courses = readCourseRows();
  if (!courses) return;

  const existing = semesterRecords.some((record) => record.semester === semester);
  if (existing && editingSemester !== semester) {
    setMessage("sgpaMessage", `Semester ${semester} already has a saved record. Use Edit in the semester list to update it.`);
    return;
  }

  const totals = calculateCourseTotals(courses);
  const record = { semester, courses };
  if (existing) {
    const index = semesterRecords.findIndex((item) => item.semester === semester);
    semesterRecords[index] = record;
  } else {
    semesterRecords.push(record);
    semesterRecords.sort((a, b) => a.semester - b.semester);
  }
  editingSemester = semester;
  const persisted = persistSemesterRecords();
  setMessage("sgpaMessage");
  setMessage("editingMessage", persisted
    ? `Semester ${semester} ${existing ? "updated" : "saved"} successfully.`
    : `Semester ${semester} is available for this session, but browser storage could not save it.`);
  document.getElementById("saveSemesterBtn").textContent = "Update semester";
  displaySgpa(totals, courses);
  renderSavedSemesters();
  renderCumulativeResults();
});

document.getElementById("resetEntryBtn").addEventListener("click", clearEntryForm);

document.getElementById("savedSemesters").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit-semester]");
  if (editButton) {
    loadRecordForEditing(Number(editButton.dataset.editSemester));
    return;
  }
  const deleteButton = event.target.closest("[data-delete-semester]");
  if (deleteButton) deleteSavedSemester(Number(deleteButton.dataset.deleteSemester));
});

semesterRecords = loadSemesterRecords();
renderSavedSemesters();
renderCumulativeResults();
