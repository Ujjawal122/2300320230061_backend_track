import { getDepots } from "../service/depotService.js";
import { getVehicles } from "../service/vehicleService.js";
import { solveService } from "../service/solveService.js";
import { Log } from "../service/logService.js";

const getDepotId = (depot) =>
  depot.ID ?? depot.id ?? depot.DepotID ?? depot.depotId;

const getVehicleDepotId = (vehicle) =>
  vehicle.DepotID ?? vehicle.depotId ?? vehicle.DepotId ?? vehicle.depot_id;

export const scheduleMaintenance = async (req, res) => {
  await Log("backend", "info", "controller", "scheduleMaintenance request received");

  try {
    await Log("backend", "debug", "service", "Fetching depots from evaluation service");
    const depots = await getDepots();

    await Log("backend", "debug", "service", "Fetching vehicles from evaluation service");
    const vehicles = await getVehicles();

    if (!Array.isArray(depots) || !Array.isArray(vehicles)) {
      await Log(
        "backend",
        "error",
        "controller",
        "Invalid data received from evaluation service – depots or vehicles is not an array"
      );
      return res.status(502).json({
        success: false,
        message: "Invalid data received from evaluation service",
      });
    }

    await Log(
      "backend",
      "info",
      "controller",
      `Running knapsack optimisation for ${depots.length} depots and ${vehicles.length} vehicles`
    );

    const data = depots.map((depot) => {
      const depotId = getDepotId(depot);

      const hasDepotField = vehicles.some(
        (v) => getVehicleDepotId(v) !== undefined
      );
      const depotVehicles = hasDepotField
        ? vehicles.filter((v) => getVehicleDepotId(v) === depotId)
        : vehicles;

      const optimized = solveService(depotVehicles, depot.MechanicHours);

      return {
        depotId,
        mechanicHours: depot.MechanicHours,
        totalImpact: optimized.totalImpact,
        selectedTasks: optimized.selectedVehicles,
      };
    });

    await Log(
      "backend",
      "info",
      "controller",
      "Maintenance schedule computed successfully"
    );

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    const errMsg = error.response?.data
      ? JSON.stringify(error.response.data)
      : error.message;

    await Log(
      "backend",
      "error",
      "controller",
      `scheduleMaintenance failed: ${errMsg}`
    );

    return res.status(500).json({
      success: false,
      message: error.response?.data || error.message,
    });
  }
};
