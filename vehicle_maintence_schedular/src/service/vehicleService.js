import axios from "axios";
import { getAccessToken } from "./authServices.js";

const BASE_URL =
  process.env.BASE_URL || "http://4.224.186.213/evaluation-service";

export const getVehicles = async () => {
  try {
    const token = await getAccessToken();

    const response = await axios.get(
      `${BASE_URL}/vehicles`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        proxy: false,
      }
    );

    return response.data.vehicles || response.data.data || response.data;
  } catch (error) {
    console.error("Failed to fetch vehicles:", error.response?.data || error.message);
    throw error;
  }
};

