let pieChartInstance = null;
let lineChartInstance = null;
let weeklyChartInstance = null;
let monthlyChartInstance = null;

const CHART_COLORS = {
  done: "#35c48b",
  remaining: "#2c313d",
  line: "#4f8cff",
  grid: "#2c313d",
  text: "#9aa3b2",
};

function renderPieChart(stats) {
  const ctx = document.getElementById("pieChart");
  const remaining = Math.max(stats.totalTasks - stats.doneTasks, 0);

  if (pieChartInstance) pieChartInstance.destroy();
  pieChartInstance = new Chart(ctx, {
    type: "pie",
    data: {
      labels: currentLang === "ar" ? ["مكتملة", "متبقية"] : ["Done", "Remaining"],
      datasets: [
        {
          data: [stats.doneTasks, remaining],
          backgroundColor: [CHART_COLORS.done, CHART_COLORS.remaining],
          borderColor: "#181b22",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: { display: true, text: t("chart_pie_title"), color: CHART_COLORS.text },
        legend: { labels: { color: CHART_COLORS.text } },
      },
    },
  });
}

function barChartOptions(titleKey) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: { ticks: { color: CHART_COLORS.text }, grid: { display: false } },
      y: { min: 0, max: 100, ticks: { color: CHART_COLORS.text }, grid: { color: CHART_COLORS.grid } },
    },
    plugins: {
      title: { display: true, text: t(titleKey), color: CHART_COLORS.text },
      legend: { display: false },
    },
  };
}

function renderWeeklyChart(stats) {
  const ctx = document.getElementById("weeklyChart");
  if (weeklyChartInstance) weeklyChartInstance.destroy();
  weeklyChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: stats.weeklyCompletion.map((w) => t("week_short") + w.week),
      datasets: [
        {
          data: stats.weeklyCompletion.map((w) => w.rate),
          backgroundColor: CHART_COLORS.line,
          borderRadius: 4,
        },
      ],
    },
    options: barChartOptions("chart_weekly_title"),
  });
}

function renderMonthlyChart(stats) {
  const ctx = document.getElementById("monthlyChart");
  if (monthlyChartInstance) monthlyChartInstance.destroy();
  monthlyChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: stats.monthlyCompletion.map((m) => m.month),
      datasets: [
        {
          data: stats.monthlyCompletion.map((m) => m.rate),
          backgroundColor: CHART_COLORS.done,
          borderRadius: 4,
        },
      ],
    },
    options: barChartOptions("chart_monthly_title"),
  });
}

function renderLineChart(stats) {
  const ctx = document.getElementById("lineChart");

  if (lineChartInstance) lineChartInstance.destroy();
  lineChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: stats.dailyCompletion.map((d) => d.day),
      datasets: [
        {
          label: t("chart_line_title"),
          // days that are still ahead stay empty instead of dropping to 0%
          data: stats.dailyCompletion.map((d) => (d.date <= localDateStr() ? d.rate : null)),
          borderColor: CHART_COLORS.line,
          backgroundColor: "rgba(79,140,255,0.15)",
          fill: true,
          tension: 0.25,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: CHART_COLORS.text, maxTicksLimit: 10 }, grid: { color: CHART_COLORS.grid } },
        y: { min: 0, max: 100, ticks: { color: CHART_COLORS.text }, grid: { color: CHART_COLORS.grid } },
      },
      plugins: {
        title: { display: true, text: t("chart_line_title"), color: CHART_COLORS.text },
        legend: { display: false },
      },
    },
  });
}
