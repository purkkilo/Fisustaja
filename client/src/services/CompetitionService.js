import axios from "./http";

const url = "api/competitions/";

function mapDates(competition) {
  return {
    ...competition,
    createdAt: competition.createdAt
      ? new Date(competition.createdAt)
      : competition.createdAt,
  };
}

class CompetitionService {
  /** List competitions matching query. Always returns an array. */
  static async list(query) {
    const res = await axios.get(url, { params: query });
    return (res.data || []).map(mapDates);
  }

  /** Fetch one competition by id. Throws on 404. */
  static async getById(id, extra = {}) {
    const res = await axios.get(url, { params: { _id: id, ...extra } });
    return mapDates(res.data);
  }

  /** Address of the competition's change messages (useLiveEvents). */
  static eventsUrl(id) {
    return `${axios.defaults.baseURL}${url}${id}/events`;
  }

  /** Create competitions; returns created doc or array. */
  static async insertCompetitions(competitions) {
    const res = await axios.post(url, competitions);
    return res.data.data;
  }

  static async updateCompetition(id, competition) {
    await axios.put(`${url}${id}/replace`, competition);
  }

  static async updateValues(id, newvalues) {
    await axios.put(`${url}${id}/update`, newvalues);
  }

  /** Finish (true) or reopen (false); returns the new status. */
  static async setFinal(id, final) {
    const res = await axios.put(`${url}${id}/finish`, { final });
    return res.data.status;
  }

  static async deleteCompetition(id) {
    await axios.delete(`${url}${id}`);
  }
}

export default CompetitionService;
