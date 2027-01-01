const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const { members } = require("./members");

// Cup Schema

const CupSchema = new Schema({
  user_id: {
    type: String,
    required: true,
  },
  members,
  name: {
    type: String,
    required: true,
  },
  year: {
    type: String,
    required: true,
  },
  // how many of a boat's best competitions count in full; -1: all of them
  meaningful_competitions: {
    type: Number,
    default: -1,
  },
  signees: { type: [Schema.Types.Mixed], required: true, default: [] },
  isPublic: {
    type: Boolean,
    default: false,
  },
  // its competitions are tests too (utils/testMark.js)
  isTest: {
    type: Boolean,
    default: false,
  },
  // where the results are from, if not from the app (utils/source.js)
  source_url: {
    type: String,
  },
  source_note: {
    type: String,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// listed per organizer, and the public ones
CupSchema.index({ user_id: 1 });
CupSchema.index({ "members.user_id": 1 });
CupSchema.index({ isPublic: 1 });

module.exports = Cup = mongoose.model("cups", CupSchema);
