const charts = {};

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// colour of a stage (1-10), shared with the 100-day map
const stageColor = (stage) => cssVar(`--s${stage}`);

function drawChart(id, config) {
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(document.getElementById(id), config);
}

function renderCharts(stats) {
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = cssVar("--text-dim");
  const rtl = document.documentElement.dir === "rtl";
  const percentAxes = {
    x: { reverse: rtl, grid: { display: false }, ticks: { maxRotation: 0, maxTicksLimit: 10 } },
    y: { position: rtl ? "right" : "left", min: 0, max: 100, ticks: { stepSize: 25 }, grid: { color: cssVar("--border") } },
  };
  const options = (extra) => ({
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    ...extra,
  });
  const barData = (rows, label, color) => ({
    labels: rows.map(label),
    datasets: [{ data: rows.map((r) => r.rate), backgroundColor: rows.map(color), borderRadius: 5, maxBarThickness: 44 }],
  });

  drawChart("lineChart", {
    type: "line",
    data: {
      labels: stats.dailyCompletion.map((d) => d.day),
      datasets: [
        {
          // days that are still ahead stay empty instead of dropping to 0%
          data: stats.dailyCompletion.map((d) => (d.date <= localDateStr() ? d.rate : null)),
          borderWidth: 2.5,
          // each stretch of the line takes the colour of its stage
          borderColor: cssVar("--accent"),
          segment: { borderColor: (ctx) => stageColor(Math.min(10, Math.floor(ctx.p1DataIndex / 10) + 1)) },
          tension: 0.25,
          pointRadius: 0,
          pointHitRadius: 12,
        },
      ],
    },
    options: options({ scales: percentAxes }),
  });

  drawChart("pieChart", {
    type: "doughnut",
    data: {
      labels: [t("chart_done"), t("chart_remaining")],
      datasets: [
        {
          data: [stats.doneTasks, Math.max(stats.totalTasks - stats.doneTasks, 0)],
          backgroundColor: [stageColor(4), cssVar("--sunken")],
          borderWidth: 0,
        },
      ],
    },
    options: options({
      cutout: "68%",
      plugins: { legend: { position: "bottom", rtl, labels: { boxWidth: 14, boxHeight: 14 } } },
    }),
  });

  drawChart("weeklyChart", {
    type: "bar",
    data: barData(
      stats.weeklyCompletion,
      (w) => t("week_short") + w.week,
      (w) => stageColor(Math.min(10, Math.ceil((w.week * 7 - 3) / 10)))
    ),
    options: options({ scales: { ...percentAxes, x: { ...percentAxes.x, ticks: { maxRotation: 0 } } } }),
  });

  drawChart("monthlyChart", {
    type: "bar",
    data: barData(
      stats.monthlyCompletion,
      (m) => formatDate(m.month + "-01", { month: "short" }),
      () => cssVar("--accent")
    ),
    options: options({ scales: percentAxes }),
  });
}
