const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const { members } = require("./members");

// Competition Schema

const CompetitionSchema = new Schema({
  user_id: {
    type: String,
    required: true,
  },
  members,
  cup_id: {
    type: String,
  },
  name: {
    type: String,
    required: true,
  },
  locality: {
    type: String,
    required: true,
  },
  cup_name: {
    type: String,
  },
  cup_placement_points: {
    type: [Schema.Types.Mixed],
  },
  cup_participation_points: {
    type: Number,
  },
  cup_points_multiplier: {
    type: Number,
  },
  start_date: {
    type: Date,
    required: true,
  },
  end_date: {
    type: Date,
    required: true,
  },
  start_time: {
    type: String,
    required: true,
  },
  end_time: {
    type: String,
    required: true,
  },
  fishes: [Schema.Types.Mixed],
  teams: [Schema.Types.Mixed],
  // Race day: draft -> signing -> weighing -> all-in -> final. Set by the
  // server from the boats; only "final" is chosen by the organizer.
  status: {
    type: String,
    enum: ["draft", "signing", "weighing", "all-in", "final"],
    default: "draft",
  },
  // Before `status`: removed from each competition by migrateCompetitions()
  state: {
    type: String,
  },
  isTeamCompetition: {
    type: Boolean,
    default: false,
  },
  isCupCompetition: {
    type: Boolean,
    default: true,
  },
  isPublic: {
    type: Boolean,
    default: false,
  },
  // made for trying the app out: never public, not counted in a real cup
  isTest: {
    type: Boolean,
    default: false,
  },
  isFinished: {
    type: Boolean,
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

// listed per organizer and per cup, and the public ones
CompetitionSchema.index({ user_id: 1 });
CompetitionSchema.index({ "members.user_id": 1 });
CompetitionSchema.index({ cup_id: 1 });
CompetitionSchema.index({ isPublic: 1 });

module.exports = Competition = mongoose.model(
  "competitions",
  CompetitionSchema,
);
