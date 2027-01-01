import axios from "./http";

/** Where the results of a competition or a cup are from. */
class SourceService {
  /**
   * @param {"competitions"|"cups"} kind
   * @returns {Promise<{ source_url: string, source_note: string }>} as saved
   */
  static async save(kind, id, { source_url, source_note }) {
    const res = await axios.put(`api/${kind}/${id}/source`, {
      source_url: source_url ?? "",
      source_note: source_note ?? "",
    });
    return res.data;
  }
}

export default SourceService;
