const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let students = [];
let books = [];
let issues = [];

// -----------------------------
// HELPER FUNCTIONS
// -----------------------------

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function showMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#b91c1c" : "#047857";
}

// -----------------------------
// DEFAULT ISSUE DATE
// -----------------------------

const issueDateInput = document.getElementById("issueDate");

const today = new Date();

const localToday =
    today.getFullYear() + "-" +
    String(today.getMonth() + 1).padStart(2, "0") + "-" +
    String(today.getDate()).padStart(2, "0");

issueDateInput.value = localToday;
issueDateInput.max = localToday;

// -----------------------------
// LOGIN
// -----------------------------

async function login(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    showMessage("loginMessage", "Logging in...");

    const { error } = await db.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        showMessage("loginMessage", error.message, true);
        return;
    }

    await loadDashboard();
}

document.getElementById("loginForm").addEventListener("submit", login);

// CHECK LOGIN SESSION

async function checkLogin() {
    const { data, error } = await db.auth.getSession();

    if (error) {
        showMessage("loginMessage", error.message, true);
        return;
    }

    if (data.session) {
        await loadDashboard();
    }
}

// LOGOUT

async function logout() {
    const { error } = await db.auth.signOut();

    if (error) {
        alert("Logout error: " + error.message);
        return;
    }

    document.getElementById("dashboard").classList.add("hidden");
    document.getElementById("loginSection").classList.remove("hidden");
}

// -----------------------------
// ADD RAFIQ
// -----------------------------

document.getElementById("studentForm").addEventListener("submit", async function(event) {

    event.preventDefault();

    const full_name = document.getElementById("studentName").value.trim();
    const roll_number = document.getElementById("rollNumber").value.trim();
    const class_name = document.getElementById("className").value.trim();

    const { error } = await db.from("students").insert([{
        full_name,
        roll_number,
        class_name
    }]);

    if (error) {
        alert("Error adding Rafiq: " + error.message);
        return;
    }

    alert("Rafiq added successfully!");

    this.reset();

    await loadDashboard();
});

// -----------------------------
// LOAD DASHBOARD
// -----------------------------

async function loadDashboard() {

    // Load Rufaqa

    const { data: studentData, error: studentError } =
        await db.from("students")
            .select("*")
            .order("full_name");

    if (studentError) {
        alert("Error loading Rufaqa: " + studentError.message);
        return;
    }

    // Load books

    const { data: bookData, error: bookError } =
        await db.from("books")
            .select("*")
            .order("book_name");

    if (bookError) {
        alert("Error loading books: " + bookError.message);
        return;
    }

    // Load issued book records

    const { data: issueData, error: issueError } =
        await db.from("book_issues")
            .select(`
                *,
                student:students(full_name, roll_number),
                book:books(book_name)
            `)
            .order("issued_at", { ascending: false });

    if (issueError) {
        alert("Error loading issued books: " + issueError.message);
        return;
    }

    students = studentData || [];
    books = bookData || [];
    issues = issueData || [];

    document.getElementById("loginSection").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");

    fillSelects();
    renderStudents();
    renderIssues();
    updateStats();
}

// -----------------------------
// FILL RAFIQ AND BOOK SELECTORS
// -----------------------------

function fillSelects() {

    const studentSelect = document.getElementById("studentSelect");
    const bookSelect = document.getElementById("bookSelect");

    studentSelect.innerHTML =
        '<option value="">Select Rafiq</option>' +

        students.map(student => `
            <option value="${student.id}">
                ${escapeHTML(student.full_name)} - ${escapeHTML(student.roll_number)}
            </option>
        `).join("");

    bookSelect.innerHTML = books.map(book => `
        <label class="book-option">
            <input type="checkbox" value="${book.id}">
            <span>${escapeHTML(book.book_name)}</span>
        </label>
    `).join("");

    updateDeadlinePreview();
}

// -----------------------------
// GET SELECTED BOOKS
// -----------------------------

function getSelectedBooks() {

    const checkboxes = document.querySelectorAll(
        '#bookSelect input[type="checkbox"]:checked'
    );

    return Array.from(checkboxes).map(checkbox => ({
        id: checkbox.value,
        name: checkbox.nextElementSibling.textContent.trim()
    }));
}

// -----------------------------
// DEADLINE PREVIEW
// -----------------------------

function updateDeadlinePreview() {

    const selectedBooks = getSelectedBooks();
    const count = selectedBooks.length;
    const issueDateValue = document.getElementById("issueDate").value;

    document.getElementById("selectedCount").textContent = count;

    document.getElementById("allowedDays").textContent =
        `${count} day(s)`;

    if (count === 0 || !issueDateValue) {

        document.getElementById("deadlinePreview").textContent =
            "Select books and issue date first";

        return;
    }

    const issuedAt = new Date(issueDateValue + "T00:00:00");

    const dueAt = new Date(issuedAt);

    dueAt.setDate(dueAt.getDate() + count);

    document.getElementById("deadlinePreview").textContent =
        dueAt.toLocaleDateString();
}

document.getElementById("bookSelect").addEventListener(
    "change",
    updateDeadlinePreview
);

document.getElementById("issueDate").addEventListener(
    "change",
    updateDeadlinePreview
);

// -----------------------------
// ISSUE BOOKS
// -----------------------------

document.getElementById("issueForm").addEventListener("submit", async function(event) {

    event.preventDefault();

    const studentId = document.getElementById("studentSelect").value;
    const selectedBooks = getSelectedBooks();
    const issueDateValue = document.getElementById("issueDate").value;
    const issueButton = document.getElementById("issueButton");

    if (!studentId) {
        alert("Please select a Rafiq.");
        return;
    }

    if (selectedBooks.length === 0) {
        alert("Please select at least one book.");
        return;
    }

    if (!issueDateValue) {
        alert("Please select the book issuance date.");
        return;
    }

    if (issueDateValue > localToday) {
        alert("Issuance date cannot be in the future.");
        return;
    }

    // Use the selected issuance date

    const issuedAt = new Date(issueDateValue + "T00:00:00");

    // Calculate deadline according to number of books

    const dueAt = new Date(issuedAt);

    dueAt.setDate(dueAt.getDate() + selectedBooks.length);

    // Prepare records

    const records = selectedBooks.map(book => ({
        student_id: studentId,
        book_id: book.id,
        issued_at: issuedAt.toISOString(),
        due_at: dueAt.toISOString(),
        status: "pending"
    }));

    issueButton.disabled = true;
    issueButton.textContent = "Issuing...";

    const { error } = await db.from("book_issues").insert(records);

    issueButton.disabled = false;
    issueButton.textContent = "Issue Selected Books";

    if (error) {
        alert("Error issuing books: " + error.message);
        return;
    }

    alert(
        `${selectedBooks.length} book(s) issued successfully!\n` +
        `Issuance Date: ${issuedAt.toLocaleDateString()}\n` +
        `Deadline: ${dueAt.toLocaleDateString()}`
    );

    this.reset();

    // Restore today's date after resetting the form

    document.getElementById("issueDate").value = localToday;

    await loadDashboard();
});

// -----------------------------
// RAFIQ RECORDS TABLE
// -----------------------------

function renderStudents() {

    const table = document.getElementById("studentsTable");

    if (students.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="4">No Rufaqa added yet.</td>
            </tr>
        `;
        return;
    }

    table.innerHTML = students.map(student => `
        <tr>
            <td>${escapeHTML(student.full_name)}</td>
            <td>${escapeHTML(student.roll_number)}</td>
            <td>${escapeHTML(student.class_name || "-")}</td>
            <td>
                <button
                    class="delete-btn"
                    onclick="deleteStudent('${student.id}')">
                    Delete Rafiq
                </button>
            </td>
        </tr>
    `).join("");
}

// -----------------------------
// DELETE RAFIQ AND ALL THEIR RECORDS
// -----------------------------

async function deleteStudent(studentId) {

    const student = students.find(s => s.id === studentId);

    if (!student) {
        alert("Rafiq not found.");
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to permanently delete ${student.full_name}?\n\n` +
        "This will also delete all their issued-book records and return history."
    );

    if (!confirmed) return;

    // First delete all book issuing records

    const { error: issueError } = await db
        .from("book_issues")
        .delete()
        .eq("student_id", studentId);

    if (issueError) {
        alert("Could not delete Rafiq's book records: " + issueError.message);
        return;
    }

    // Then delete Rafiq

    const { error: studentError } = await db
        .from("students")
        .delete()
        .eq("id", studentId);

    if (studentError) {
        alert("Could not delete Rafiq: " + studentError.message);
        return;
    }

    alert("Rafiq and their book records have been deleted.");

    await loadDashboard();
}

// -----------------------------
// GROUP ISSUED BOOKS BY RAFIQ
// -----------------------------

function renderIssues() {

    const table = document.getElementById("issuesTable");

    if (issues.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="4">No books issued yet.</td>
            </tr>
        `;
        return;
    }

    const groupedIssues = {};

    issues.forEach(issue => {

        const studentId = issue.student_id;

        if (!groupedIssues[studentId]) {
            groupedIssues[studentId] = [];
        }

        groupedIssues[studentId].push(issue);
    });

    table.innerHTML = Object.entries(groupedIssues).map(([studentId, studentIssues]) => {

        const firstIssue = studentIssues[0];

        const studentName = firstIssue.student?.full_name || "Unknown";
        const rollNumber = firstIssue.student?.roll_number || "";

        const details = studentIssues.map(issue => {

            const bookName = issue.book?.book_name || "Unknown";
            const returned = issue.status === "returned";

            const expired =
                !returned &&
                new Date(issue.due_at).getTime() <= Date.now();

            let statusText = "Pending";
            let statusClass = "pending";

            if (returned) {
                statusText = "Returned";
                statusClass = "returned";
            } else if (expired) {
                statusText = "Expired";
                statusClass = "expired";
            }

            return `
                <tr>
                    <td>${escapeHTML(bookName)}</td>

                    <td>${new Date(issue.issued_at).toLocaleDateString()}</td>

                    <td>${new Date(issue.due_at).toLocaleDateString()}</td>

                    <td>
                        <span
                            class="countdown"
                            data-deadline="${escapeHTML(issue.due_at)}"
                            data-returned="${returned}">
                            ${returned
                                ? "Returned"
                                : formatTime(new Date(issue.due_at).getTime() - Date.now())
                            }
                        </span>
                    </td>

                    <td>
                        <span class="status ${statusClass}">
                            ${statusText}
                        </span>
                    </td>

                    <td>
                        <div class="action-buttons">

                            ${!returned ? `
                                <button
                                    class="complete-btn"
                                    onclick="markReturned('${issue.id}')">
                                    Mark Returned
                                </button>
                            ` : ""}

                            <button
                                class="delete-btn"
                                onclick="deleteIssue('${issue.id}')">
                                Delete Record
                            </button>

                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        return `
            <!-- RAFIQ SUMMARY -->

            <tr>
                <td>
                    <button
                        class="student-name-btn"
                        onclick="toggleStudentDetails('${studentId}')">
                        ${escapeHTML(studentName)}
                    </button>
                </td>

                <td>${escapeHTML(rollNumber)}</td>

                <td>
                    <strong>${studentIssues.length}</strong>
                </td>

                <td>
                    <button
                        class="complete-btn"
                        onclick="toggleStudentDetails('${studentId}')">
                        View Details
                    </button>
                </td>
            </tr>

            <!-- EXPANDABLE BOOK DETAILS -->

            <tr id="details-${studentId}" class="details-row hidden">
                <td colspan="4">

                    <div class="table-wrapper">
                        <table class="details-table">

                            <thead>
                                <tr>
                                    <th>Book</th>
                                    <th>Issued At</th>
                                    <th>Deadline</th>
                                    <th>Time Remaining</th>
                                    <th>Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                ${details}
                            </tbody>

                        </table>
                    </div>

                </td>
            </tr>
        `;

    }).join("");

    updateTimers();
}

// -----------------------------
// EXPAND / COLLAPSE RAFIQ DETAILS
// -----------------------------

function toggleStudentDetails(studentId) {

    const row = document.getElementById(`details-${studentId}`);

    if (!row) return;

    row.classList.toggle("hidden");
}

// -----------------------------
// DELETE INDIVIDUAL BOOK RECORD
// -----------------------------

async function deleteIssue(issueId) {

    const confirmed = confirm(
        "Are you sure you want to permanently delete this book issuing record?"
    );

    if (!confirmed) return;

    const { error } = await db
        .from("book_issues")
        .delete()
        .eq("id", issueId);

    if (error) {
        alert("Error deleting record: " + error.message);
        return;
    }

    alert("Book issuing record deleted successfully.");

    await loadDashboard();
}

// -----------------------------
// FORMAT COUNTDOWN
// -----------------------------

function formatTime(milliseconds) {

    if (milliseconds <= 0) {
        return "Expired";
    }

    const totalSeconds = Math.floor(milliseconds / 1000);

    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

// -----------------------------
// LIVE COUNTDOWN
// -----------------------------

function updateTimers() {

    document.querySelectorAll(".countdown").forEach(timer => {

        if (timer.dataset.returned === "true") return;

        const deadline = new Date(timer.dataset.deadline).getTime();

        timer.textContent = formatTime(deadline - Date.now());
    });
}

setInterval(updateTimers, 1000);

// -----------------------------
// MARK BOOK AS RETURNED
// -----------------------------

async function markReturned(issueId) {

    const confirmed = confirm("Has this book been returned?");

    if (!confirmed) return;

    const { error } = await db
        .from("book_issues")
        .update({
            status: "returned",
            returned_at: new Date().toISOString()
        })
        .eq("id", issueId);

    if (error) {
        alert("Error updating return status: " + error.message);
        return;
    }

    await loadDashboard();
}

// -----------------------------
// DASHBOARD STATISTICS
// -----------------------------

function updateStats() {

    const totalIssued = issues.length;

    const returned = issues.filter(
        issue => issue.status === "returned"
    ).length;

    const pending = issues.filter(
        issue => issue.status === "pending"
    ).length;

    document.getElementById("studentCount").textContent =
        students.length;

    document.getElementById("issuedCount").textContent =
        totalIssued;

    document.getElementById("returnedCount").textContent =
        returned;

    document.getElementById("pendingCount").textContent =
        pending;
}

// -----------------------------
// START APPLICATION
// -----------------------------

checkLogin();