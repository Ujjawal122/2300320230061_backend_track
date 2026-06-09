import { getDepots } from "../services/depot.service.js";
import { getVehicles } from "../services/vehicle.service.js";
import { optimizeVehicles } from "../services/knapsack.service.js";

export const scheduleMaintenance = async (
  req,
  res
) => {
  try {
    const depots = await getDepots();
    const vehicles = await getVehicles();

    const result = depots.map((depot) => {
      const optimized = optimizeVehicles(
        vehicles,
        depot.MechanicHours
      );

      return {
        depotId: depot.ID,
        mechanicHours: depot.MechanicHours,
        totalImpact: optimized.totalImpact,
        selectedTasks: optimized.selectedVehicles,
      };
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};