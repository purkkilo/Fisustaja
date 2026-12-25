import axios from "./http";

const url = (kind, id) => `api/${kind}/${id}/members`;

/**
 * The people a competition or a cup is shared with. `kind` is
 * "competitions" or "cups". Each returns the list as it is now:
 * { owner, members, cup }, where a competition's `cup` has its cup's people.
 */
class PeopleService {
  static async list(kind, id) {
    return (await axios.get(url(kind, id))).data;
  }

  /** Add a user by name, or change the user's role. */
  static async save(kind, id, { name, role }) {
    return (await axios.put(url(kind, id), { name, role })).data;
  }

  static async remove(kind, id, userId) {
    return (await axios.delete(`${url(kind, id)}/${userId}`)).data;
  }
}

export default PeopleService;
