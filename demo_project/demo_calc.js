const scores = [78, 92, 85, 88, 95];
const targetScore = 85;

function summarizeScores(values, target) {
  let total = 0;
  let highest = values[0];
  let atOrAboveTarget = 0;

  for (const value of values) {
    total += value;
    if (value > highest) {
      highest = value;
    }
    if (value >= target) {
      atOrAboveTarget += 1;
    }
  }

  return {
    total,
    average: total / values.length,
    highest,
    atOrAboveTarget,
  };
}

const summary = summarizeScores(scores, targetScore);

console.log("JavaScript score summary");
console.log(`Scores: ${scores.join(", ")}`);
console.log(`Total: ${summary.total}`);
console.log(`Average: ${summary.average.toFixed(2)}`);
console.log(`Highest: ${summary.highest}`);
console.log(`At or above ${targetScore}: ${summary.atOrAboveTarget}`);
