import axios from "axios";

let accessToken = null;
let tokenExpiry = null;
const BASE_URL =
  process.env.BASE_URL || "http://4.224.186.213/evaluation-service";

export const getAccessToken = async () => {
  try {
    if (
      accessToken &&
      tokenExpiry &&
      Date.now() < tokenExpiry
    ) {
      return accessToken;
    }

    const response = await axios.post(
      `${BASE_URL}/auth`,
      {
        email: process.env.EMAIL,
        name: process.env.NAME,
        rollNo: process.env.ROLL_NO,
        accessCode: process.env.ACCESS_CODE,
        clientID: process.env.CLIENT_ID,
        clientSecret: process.env.CLIENT_SECRET,
      },
      {
        proxy: false,
      }
    );

    accessToken =
      response.data.access_token ||
      response.data.accessToken ||
      response.data.token;

    if (!accessToken) {
      throw new Error("Authentication response did not include an access token");
    }

    const expiresIn = response.data.expires_in || response.data.expiresIn;
    tokenExpiry =
      expiresIn && expiresIn > 1000000000
        ? expiresIn * 1000
        : Date.now() + (expiresIn || 3600) * 1000;

    console.log("New access token generated");

    return accessToken;
  } catch (error) {
    console.error(
      "Authentication failed:",
      error.response?.data || error.message
    );
    throw error;
  }
};
