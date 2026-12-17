
// =========================================
// DEVDOCK - EVENTS PAGE FUNCTIONALITY
// =========================================

const searchInput = document.getElementById("eventSearch");
const categoryFilter = document.getElementById("categoryFilter");
const modeFilter = document.getElementById("modeFilter");
const eventCards = document.querySelectorAll(".event-card");
const noResults = document.getElementById("noResults");

// Filter events
function filterEvents() {

    const searchText = searchInput.value.toLowerCase().trim();
    const selectedCategory = categoryFilter.value;
    const selectedMode = modeFilter.value;

    let visibleEvents = 0;

    eventCards.forEach((card) => {

        const title = card.querySelector("h2").textContent.toLowerCase();
        const description = card.querySelector("p").textContent.toLowerCase();

        const category = card.dataset.category;
        const mode = card.dataset.mode;

        const matchesSearch =
            title.includes(searchText) ||
            description.includes(searchText);

        const matchesCategory =
            selectedCategory === "all" ||
            category === selectedCategory;

        const matchesMode =
            selectedMode === "all" ||
            mode === selectedMode;

        const shouldShow =
            matchesSearch &&
            matchesCategory &&
            matchesMode;

        card.style.display = shouldShow ? "" : "none";

        if (shouldShow) {
            visibleEvents++;
        }
    });

    noResults.hidden = visibleEvents !== 0;
}

// Listen for search input
searchInput.addEventListener("input", filterEvents);

// Listen for category changes
categoryFilter.addEventListener("change", filterEvents);

// Listen for mode changes
modeFilter.addEventListener("change", filterEvents);

// Initial filtering
filterEvents();

// Update footer year
const currentYear = document.getElementById("currentYear");

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}
