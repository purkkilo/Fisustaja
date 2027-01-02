import axios from "./http";

class RecordsService {
  /**
   * The records of the public results, see server/utils/records.js.
   * @returns {Promise<{ competitions: number, since: string | null,
   *   cups: object[], species: object[], catches: object, people: object[],
   *   races: object, years: object[] }>}
   */
  static async get() {
    const res = await axios.get("api/records");
    return res.data;
  }
}

export default RecordsService;
