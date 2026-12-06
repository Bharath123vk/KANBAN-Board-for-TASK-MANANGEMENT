import axios from "axios";
export const labels = {
  Pending: "Pending",
  Processing: "In Progress",
  Done: "Completed",
};
export const statuses = Object.keys(labels);
export function request(token, method, path, data, signal) {
  return axios({
    method,
    url: "/api" + path,
    data,
    signal,
    timeout: 12000,
    headers: { Authorization: "Bearer " + token },
  });
}
export const errorMessage = (e) =>
  e.response?.data?.error?.message || "Connection failed. Please try again.";
