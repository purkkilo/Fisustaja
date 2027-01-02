import axios, { SAVE_TIMEOUT_MS } from "./http";

const url = "api/results/";

function mapDates(result) {
  return {
    ...result,
    createdAt: result.createdAt ? new Date(result.createdAt) : result.createdAt,
  };
}

class ResultService {
  /** List results matching query. Always returns an array. */
  static async list(query) {
    const res = await axios.get(url, { params: query });
    return (res.data || []).map(mapDates);
  }

  /**
   * Public results of everyone with the name, newest first.
   * @returns {Promise<{ total: number, results: object[] }>}
   */
  static async byName(name) {
    const res = await axios.get(`${url}by-name`, { params: { name } });
    return res.data;
  }

  /**
   * Import boats to one competition, also with their catches: a list of
   * { details, returned, fishes, biggest }, see the route.
   * @returns {Promise<{ added: number, weighed: number }>}
   */
  static async importBoats(competition_id, boats) {
    const res = await axios.post(`${url}import`, { competition_id, boats });
    return res.data.data;
  }

  static async updateManyResults(ids, valueToSet) {
    await axios.put(
      `${url}update-many`,
      { ids, valueToSet },
      { timeout: SAVE_TIMEOUT_MS },
    );
  }

  /**
   * Save a boat's signing details: { competition_id, create, details,
   * expected }, see the route. A new boat's id is made up here.
   * @returns {Promise<{ result: object }>} the saved boat
   */
  static async sign(id, signing) {
    const res = await axios.put(`${url}${id}/sign`, signing, {
      timeout: SAVE_TIMEOUT_MS,
    });
    return { result: mapDates(res.data.result) };
  }

  /**
   * Record a weighing: { fishes: [{ id, weights }] }, or { returned: false }
   * to put the boat back on the water. The server scores it. For `expected`
   * and `waited` see the route.
   * @returns {Promise<{ result: object, status: string }>}
   */
  static async weigh(id, weighing) {
    const res = await axios.put(`${url}${id}/weigh`, weighing, {
      timeout: SAVE_TIMEOUT_MS,
    });
    return { result: mapDates(res.data.result), status: res.data.status };
  }

  static async deleteResult(id) {
    await axios.delete(`${url}${id}`, { timeout: SAVE_TIMEOUT_MS });
  }
}

export default ResultService;
