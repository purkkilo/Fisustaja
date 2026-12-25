import axios, { SAVE_TIMEOUT_MS } from "./http";

const url = "api/fishes/";

function mapDates(fish) {
  return {
    ...fish,
    createdAt: fish.createdAt ? new Date(fish.createdAt) : fish.createdAt,
  };
}

class FishService {
  /** List fishes matching query. Always returns an array. */
  static async list(query) {
    const res = await axios.get(url, { params: query });
    return (res.data || []).map(mapDates);
  }

  /**
   * Save a boat's biggest fish of a species; replaces the earlier one.
   * @param {{ competition_id: string, boat_number: number, fish_id: number, weight: number }} fish
   * @returns {Promise<object>} the saved fish
   */
  static async saveBiggest(fish) {
    const res = await axios.put(`${url}biggest`, fish, {
      timeout: SAVE_TIMEOUT_MS,
    });
    return mapDates(res.data);
  }
}

export default FishService;
