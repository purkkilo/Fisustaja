// The people a cup or a competition is shared with, besides its owner
// (user_id). What each role may do is in utils/ownership.js.
const MEMBER_ROLES = ["organizer", "weigher"];

const members = {
  type: [
    {
      _id: false,
      user_id: { type: String, required: true },
      role: { type: String, enum: MEMBER_ROLES, required: true },
    },
  ],
  default: [],
};

module.exports = { MEMBER_ROLES, members };
