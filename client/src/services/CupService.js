import axios from "./http";

const url = "api/cups/";

function mapDates(cup) {
  return {
    ...cup,
    createdAt: cup.createdAt ? new Date(cup.createdAt) : cup.createdAt,
  };
}

class CupService {
  /**
   * List cups matching query, without their boats (signees): fetch one cup
   * by id for those. Always returns an array.
   */
  static async list(query) {
    const res = await axios.get(url, { params: query });
    return (res.data || []).map(mapDates);
  }

  /** Fetch one cup by id. Throws on 404. */
  static async getById(id, extra = {}) {
    const res = await axios.get(url, { params: { _id: id, ...extra } });
    return mapDates(res.data);
  }

  /** Create cups; returns created doc or array. */
  static async insertCup(cup) {
    const res = await axios.post(url, cup);
    return res.data.data;
  }

  /**
   * Create a cup from the "new cup" dialog's form.
   * @param form { name, year, limit, isTest } where limit is the number
   *   of counted competitions, or null for all of them
   */
  static createFromForm({ name, year, limit, isTest = false }) {
    return this.insertCup([
      {
        name: name.trim(),
        year: String(year),
        meaningful_competitions: limit ? Number(limit) : -1,
        isTest,
      },
    ]);
  }

  static async updateValues(id, newvalues) {
    await axios.put(`${url}${id}/update`, newvalues);
  }

  // The cup's boats are changed one at a time, so that two laptops don't
  // overwrite each other's. Each returns the cup's boats as they are now.

  static async addBoat(id, boat) {
    const res = await axios.post(`${url}${id}/boats`, boat);
    return res.data.data;
  }

  static async updateBoat(id, boatNumber, details) {
    const res = await axios.put(`${url}${id}/boats/${boatNumber}`, details);
    return res.data.data;
  }

  static async deleteBoat(id, boatNumber) {
    const res = await axios.delete(`${url}${id}/boats/${boatNumber}`);
    return res.data.data;
  }
}

export default CupService;
