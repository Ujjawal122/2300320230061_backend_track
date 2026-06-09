const getRepairTime = (vehicle) =>
  Number(
    vehicle.Duration ??
    vehicle.EstimatedRepairTime ??
    vehicle.estimatedRepairTime ??
    0
  );

const getImpactScore = (vehicle) =>
  Number(
    vehicle.Impact ??
    vehicle.OperationalImpactScore ??
    vehicle.operationalImpactScore ??
    0
  );

export const solveService = (vehicles, mechanicHours) => {
  const availableHours = Math.floor(Number(mechanicHours) || 0);
  const n = vehicles.length;

  const dp = Array.from({ length: n + 1 }, () =>
    Array(availableHours + 1).fill(0)
  );

  for (let i = 1; i <= n; i++) {
    const repairTime = getRepairTime(vehicles[i - 1]);
    const score = getImpactScore(vehicles[i - 1]);

    for (let h = 0; h <= availableHours; h++) {
      if (repairTime <= h) {
        dp[i][h] = Math.max(dp[i - 1][h], score + dp[i - 1][h - repairTime]);
      } else {
        dp[i][h] = dp[i - 1][h];
      }
    }
  }

  const selectedVehicles = [];
  let h = availableHours;

  for (let i = n; i > 0; i--) {
    if (dp[i][h] !== dp[i - 1][h]) {
      selectedVehicles.push(vehicles[i - 1]);
      h -= getRepairTime(vehicles[i - 1]);
    }
  }

  return {
    totalImpact: dp[n][availableHours],
    selectedVehicles: selectedVehicles.reverse(),
  };
};
