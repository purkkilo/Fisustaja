import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { AxiosError } from "axios";
import axios, { setupAuthInterceptor } from "./http";

const onUnauthorized = vi.fn();
const originalAdapter = axios.defaults.adapter;
let answers; // status (or "offline") per request, in order
let requests;

beforeAll(() => setupAuthInterceptor({ onUnauthorized }));
beforeEach(() => {
  onUnauthorized.mockClear();
  requests = [];
  axios.defaults.adapter = async (config) => {
    requests.push(config.url);
    const status = answers.shift();
    if (status === "offline")
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    const response = { status, data: {}, headers: {}, config };
    if (status >= 400)
      throw new AxiosError("failed", "ERR", config, null, response);
    return response;
  };
});
afterEach(() => (axios.defaults.adapter = originalAdapter));

describe("expired access token", () => {
  it("refreshes the session and repeats the request", async () => {
    answers = [401, 200, 200];
    expect((await axios.get("api/results/")).status).toBe(200);
    expect(requests).toEqual([
      "api/results/",
      "api/users/refresh",
      "api/results/",
    ]);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("logs out when the server says the session is over", async () => {
    answers = [401, 401];
    await expect(axios.get("api/results/")).rejects.toThrow();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it.each(["offline", 503])("stays logged in after %s", async (failure) => {
    answers = [401, failure];
    await expect(axios.get("api/results/")).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();

    // and the next request can refresh the session
    answers = [401, 200, 200];
    expect((await axios.get("api/results/")).status).toBe(200);
  });

  it("stays logged in when the repeated request fails", async () => {
    answers = [401, 200, 409];
    await expect(axios.get("api/results/")).rejects.toMatchObject({
      response: { status: 409 },
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
