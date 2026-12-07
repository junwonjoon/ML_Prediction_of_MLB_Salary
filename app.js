const byId = id => document.getElementById(id);
const player = byId("player");
const model = byId("model");
const money = value => value.toLocaleString("en-US", {style:"currency", currency:"USD", maximumFractionDigits:0});
let revealed = false;

function drawChart(key) {
  const ctx = byId("chart-"+key).getContext("2d");
  const canvas = ctx.canvas;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale,scale);
  const x = value => 44 + (value - low) / (high - low) * (width-58);
  const y = value => height-52 - (value - low) / (high - low) * (height-72);
  ctx.font = "12px system-ui";
  ctx.fillStyle = "#262626";
  for (let tick = low; tick <= high; tick += width < 420 ? 10 : 5) {
    ctx.strokeStyle = "#aaa";
    ctx.beginPath();
    ctx.moveTo(x(tick),20); ctx.lineTo(x(tick),height-52);
    ctx.moveTo(44,y(tick)); ctx.lineTo(width-14,y(tick)); ctx.stroke();
    ctx.textAlign = "center"; ctx.fillText(tick,x(tick),height-33);
    ctx.textAlign = "right"; ctx.fillText(tick,38,y(tick)+5);
  }
  ctx.textAlign = "center";
  ctx.fillText("Actual salary ($ millions)", width/2,height-8);
  ctx.save(); ctx.translate(12,height/2); ctx.rotate(-Math.PI/2);
  ctx.fillText("Predicted salary ($ millions)",0,0); ctx.restore();
  ctx.strokeStyle = "#505050"; ctx.setLineDash([5,5]);
  ctx.beginPath(); ctx.moveTo(x(low),y(low)); ctx.lineTo(x(high),y(high)); ctx.stroke(); ctx.setLineDash([]);
  function dot(row, color, radius) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(x(row.salary/1e6), y(row[key]/1e6), radius, 0, Math.PI*2); ctx.fill();
  }
  matched.forEach(row => dot(row,"#33333368",2.6));
  if (byId("misses").checked) {
    largestMisses(key).forEach(row => dot(row,"#141414",3.5));
  }
  if (revealed && current.history !== null) {
    dot(current,"#151515",7);
    dot(current,"#fff",4);
  }
}

const matched = records.filter(row => row.history !== null);
const groups = {with: matched, without: records.filter(row => row.history === null)};
const cohort = byId("cohort");
cohort.add(new Option(`With previous salary · ${matched.length} records`, "with"));
cohort.add(new Option(`Without previous salary · ${groups.without.length.toLocaleString()} records`, "without"));
const errorRankings = new Map();
function largestMisses(key, scope = "matched") {
  const cacheKey = key + ":" + scope;
  if (!errorRankings.has(cacheKey)) {
    const rows = scope === "matched" ? [...matched] : records.filter(row => row[key] !== null);
    const error = row => Math.abs(row[key]-row.salary);
    rows.sort((a,b) => error(b)-error(a));
    errorRankings.set(cacheKey,rows.slice(0,50));
  }
  return errorRankings.get(cacheKey);
}
const keys = Array.from(model.options, opt => opt.value);
const values = matched.flatMap(row => [row.salary,...keys.map(key => row[key])]);
const low = Math.floor(Math.min(0,...values)/5e6)*5;
const high = Math.ceil(Math.max(...values)/5e6)*5;
const avgSalary = matched.reduce((sum,r) => sum+r.salary,0)/matched.length;
const variance = matched.reduce((sum,r) => sum+(r.salary-avgSalary)**2,0);
function addRow(body, cells) {
  const tr = body.insertRow();
  for (const value of cells) {
    const cell = tr.insertCell();
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value;
  }
  return tr;
}
for (const opt of model.options) {
  const key = opt.value;
  const error = r => Math.abs(r[key]-r.salary);
  const squared = matched.reduce((sum,r) => sum+error(r)**2,0);
  const mae = matched.reduce((sum,r) => sum+error(r),0)/matched.length;
  byId("errorModel").add(new Option(opt.text,key));
  const figure = document.createElement("figure");
  figure.className = "panel";
  figure.dataset.key = key;
  const score = (1-squared/variance).toFixed(3);
  const scoredLabel = opt.text+" · R² "+score;
  byId("graphModel").add(new Option(scoredLabel,key));
  const title = document.createElement("h3");
  title.textContent = opt.text;
  const caption = document.createElement("figcaption");
  caption.textContent = "R² " + (1-squared/variance).toFixed(3) + " · MAE " + money(mae);
  const canvas = document.createElement("canvas");
  canvas.id = "chart-"+key;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",opt.text+" actual versus predicted salaries. "+caption.textContent);
  opt.text = scoredLabel;
  figure.append(title,caption,canvas);
  byId("graphs").insertBefore(figure,byId("graphs").lastElementChild);

}
let current = matched.find(r => r.name === "David Ortiz") || matched[0];
const signedMoney = (estimate,actual) => estimate === actual ? "Exact match" :
  money(Math.abs(estimate-actual)) + (estimate > actual ? " over" : " under");
function payLine(label, value) {
  const div = document.createElement("div");
  const strong = document.createElement("strong");
  div.append(label,strong);
  strong.textContent = value;
  return div;
}
let displayedPrediction = null;
let tweenFrame;
function prediction(animate = false) {
  cancelAnimationFrame(tweenFrame);
  const box = byId("estimate");
  box.replaceChildren();
  const status = byId("prediction-status");
  if (!byId("peek").checked && !revealed) {
    displayedPrediction = null;
    status.textContent = "";
    return;
  }
  const target = current[model.value];
  const line = payLine("Model prediction",money(target));
  box.append(line);
  if (target < 0) box.append("This model can estimate a salary below zero.");
  status.textContent = "Model prediction "+money(target);
  const start = displayedPrediction;
  displayedPrediction = target;
  if (animate !== true || start === null || start === target || reduceMotion.matches) return;
  const number = line.querySelector("strong");
  const since = performance.now();
  function tick(now) {
    const progress = Math.min(1,(now-since)/250);
    displayedPrediction = target + (start-target)*(1-progress)**3;
    number.textContent = money(displayedPrediction);
    if (progress < 1) tweenFrame = requestAnimationFrame(tick);
  }
  tick(since);
}
function result() {
  const box = byId("result");
  box.replaceChildren();
  if (!revealed) return;
  const actual = current.salary;
  const estimate = Math.round(current[model.value]);
  const guess = byId("guess").valueAsNumber;
  function errorLine(label, amount) {
    const line = payLine(label,signedMoney(amount,actual));
    if (amount !== actual) {
      line.className = amount < actual ? "under" : "over";
      const relativeError = Math.abs(amount - actual) / actual;
      line.style.setProperty("--miss", Math.min(relativeError, 1) * 100 + "%");
    }
    return line;
  }
  if (Number.isFinite(guess)) {
    const userMiss = Math.abs(guess-actual);
    const modelMiss = Math.abs(estimate-actual);
    const outcome = document.createElement("strong");
    outcome.className = "outcome";
    if (userMiss === modelMiss) {
      outcome.textContent = "Tie — equally close";
    } else {
      const userWon = userMiss < modelMiss;
      outcome.classList.add(userWon ? "user-win" : "model-win");
      outcome.textContent = (userWon ? "You win" : "Model wins")+" — closer by "+money(Math.abs(userMiss-modelMiss));
    }
    box.append(outcome);
  }
  box.append(payLine("Actual salary",money(actual)),errorLine("Model error",estimate));
  if (Number.isFinite(guess)) box.append(errorLine("Your error",guess));
}
const visibleCharts = new Set();
function chart() { visibleCharts.forEach(drawChart); }
function resultsView(animate = false) {
  prediction(animate); result(); chart();
  if (byId("graphModel").value === "all") byId("errorModel").value = model.value;
  renderErrors();
}
function renderErrors() {
  if (!byId("errors").open) return;
  const key = byId("errorModel").value;
  const scope = byId("errorScope").value;
  const ranking = largestMisses(key,scope);
  const body = byId("errorRows");
  const listKey = key + ":" + scope;
  const toggle = byId("moreErrors");
  if (body.dataset.list !== listKey) toggle.setAttribute("aria-expanded","false");
  const expanded = toggle.getAttribute("aria-expanded") === "true";
  const count = expanded ? ranking.length : 5;
  if (body.dataset.list === listKey && body.rows.length === count) return;
  body.dataset.list = listKey;
  toggle.textContent = expanded ? "Show first 5" : "Show all 50";
  const population = scope === "matched" ? matched.length : records.filter(row => row[key] !== null).length;
  byId("metrics").textContent = "Showing "+count+" largest errors among "+population.toLocaleString()+" validation records.";
  body.replaceChildren();
  for (const row of ranking.slice(0,count)) {
    const button = document.createElement("button");
    button.className = "rowlink";
    button.textContent = row.name+" · "+row.yearID+" · "+row.teamID;
    button.onclick = () => {
      cohort.value = row.history === null ? "without" : "with";
      byId("search").value = "";
      model.value = key;
      filterPlayers(row);
      resultsView();
      byId("errors").open = false;
      location.hash = "play";
      byId("play").scrollIntoView();
      player.focus({preventScroll:true});
    };
    addRow(body,[button,money(row.salary),money(row[key]),signedMoney(row[key],row.salary)]);
  }
}
let statFrame;
function renderBatting(row,season) {
  cancelAnimationFrame(statFrame);
  const body = byId("batting");
  const stats = [["BA","Batting avg.","AVG"],["HR","Home runs","HR"],["RBI","Runs batted in","RBI"],["G","Games","games"]];
  const transitions = stats.map(([key,label,unit],i) => {
    const tr = body.rows[i] || addRow(body,[label,"","",""]);
    const digits = key === "BA" ? 3 : 0;
    const averageDigits = key === "BA" ? 3 : 1;
    const target = key === "BA" ? (row.AB ? row.H/row.AB : null) : row[key];
    const previous = parseFloat(tr.cells[1].textContent);
    const previousAvg = parseFloat(tr.cells[2].textContent);
    return progress => {
      const interpolate = (from,to) => Number.isFinite(from) && progress < 1 ? from+(to-from)*progress : to;
      const actual = target === null ? "—" : interpolate(previous,target).toFixed(digits);
      const average = interpolate(previousAvg,season[key]).toFixed(averageDigits);
      const delta = Number((Number(actual)-Number(average)).toFixed(averageDigits));
      const diffCell = tr.cells[3];
      tr.cells[1].textContent = actual;
      tr.cells[2].textContent = average;
      diffCell.textContent = actual === "—" ? "—" : delta === 0 ? "At average" :
        (delta>0 ? "+" : "−")+Math.abs(delta).toFixed(averageDigits)+" "+unit;
      diffCell.className = delta>0 ? "above" : delta<0 ? "below" : "";
    };
  });
  const start = performance.now();
  function frame(now) {
    const t = reduceMotion.matches ? 1 : Math.min(1,(now-start)/360);
    transitions.forEach(update => update(1-(1-t)**3));
    if (t<1) statFrame = requestAnimationFrame(frame);
  }
  frame(body.dataset.ready ? start : start+360);
  body.dataset.ready = "true";
}
function selectRecord() {
  const next = records[Number(player.value)];
  byId("name").textContent = next.name;
  if (current === next && byId("batting").rows.length) return;
  current = next;
  revealed = false;
  byId("guess").value = "";
  for (const opt of model.options) opt.disabled = current[opt.value] === null;
  if (current[model.value] === null) model.value = "xgb";
  byId("availability").textContent = current.history === null ? "Salary-history models are unavailable for this record." : "";
  const season = seasons[current.yearID];
  byId("seasonLabel").textContent = current.yearID+" avg.";
  byId("seasonPay").textContent = money(season.salary);
  byId("priorPay").textContent = current.history === null ? "Unavailable" : money(current.history);
  renderBatting(current,season);
  resultsView();
}
const indices = new Map(records.map((row,i) => [row,i]));
function filterPlayers(preferred) {
  const query = byId("search").value.trim().toLowerCase();
  const matches = groups[cohort.value].filter(row => row.name.toLowerCase().includes(query));
  player.replaceChildren(...matches.map(r => new Option(r.name+" · "+r.yearID+" · "+r.teamID,indices.get(r))));
  const missing = !matches.length;
  byId("empty").textContent = missing ? "No matching player. Try another name or salary-history group." : "";
  for (const element of document.querySelectorAll(".stats,.salaries,.call")) element.hidden = missing;
  player.disabled = missing;
  if (missing) { byId("name").textContent = "Find a player"; return; }
  if (matches.includes(preferred)) player.value = indices.get(preferred);
  selectRecord();
}
cohort.onchange = () => {
  if (model.value === "blend" || model.value === "xgb") {
    model.value = cohort.value === "with" ? "blend" : "xgb";
  }
  byId("search").value = "";
  filterPlayers();
};
byId("search").oninput = () => filterPlayers(current);
player.onchange = selectRecord;
model.onchange = () => resultsView(true);
byId("peek").onchange = prediction;
byId("misses").onchange = chart;
byId("guess").oninput = () => {
  if (revealed) { revealed = false; prediction(); result(); chart(); }
};
byId("game").onsubmit = event => { event.preventDefault(); revealed = true; prediction(); result(); chart(); };
function drawPlayer() {
  const candidates = groups[cohort.value].filter(row => row.name !== current.name);
  const next = candidates[Math.floor(Math.random() * candidates.length)];
  if (!byId("search").value && player.options.length) {
    player.value = indices.get(next);
    selectRecord();
  } else {
    byId("search").value = "";
    filterPlayers(next);
  }
}
function markSection(active) {
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === "#" + active) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }

}
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
byId("graphModel").onchange = () => {
  const key = byId("graphModel").value;
  byId("graphs").classList.toggle("focused",key !== "all");
  for (const fig of document.querySelectorAll("#graphs figure")) {
    fig.hidden = key !== "all" && fig.dataset.key !== key;
  }
  byId("errors").open = key !== "all";
  byId("errorModel").disabled = key !== "all";
  byId("errorModel").value = key === "all" ? model.value : key;
  renderErrors();
  chart();
};
byId("random").onclick = drawPlayer;
drawPlayer();
byId("errorModel").onchange = renderErrors;
byId("errorScope").onchange = renderErrors;
byId("moreErrors").onclick = event => {
  const toggle = event.currentTarget;
  toggle.setAttribute("aria-expanded",String(toggle.getAttribute("aria-expanded") !== "true"));
  renderErrors();
};
byId("errors").ontoggle = renderErrors;
const sections = Array.from(document.querySelector("main").children);
function updateScroll() {
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight-2;
  const section = atEnd ? sections.at(-1) : sections.filter(el => el.getBoundingClientRect().top <= innerHeight*.32).at(-1);
  markSection((section || sections[0]).id);
}
window.addEventListener("scroll",updateScroll,{passive:true});
window.addEventListener("resize",updateScroll);
updateScroll();
const chartVisibility = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    const key = target.closest("figure").dataset.key;
    if (isIntersecting) { visibleCharts.add(key); drawChart(key); }
    else visibleCharts.delete(key);
  }
});
const resizeCharts = new ResizeObserver(entries => {
  for (const {target} of entries) {
    const key = target.closest("figure").dataset.key;
    if (visibleCharts.has(key)) drawChart(key);
  }
});
for (const key of keys) {
  const canvas = byId("chart-"+key);
  chartVisibility.observe(canvas);
  resizeCharts.observe(canvas);
}
