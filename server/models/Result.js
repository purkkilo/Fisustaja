const mongoose = require("mongoose");
const Schema = mongoose.Schema;

// Result Schema
/*
      boat_number: 4,
      captain_name: "test4",´
      temp_captain_name: "temptest4",
      locality: "testlocality",
      crew: ["t2", "t1"],
      fishes: [{"name": "Lohi", "weight": 1},{"name": "Hauki", "weight": 2}],
      competition_id: "665e652954728ad48eff6aa0",
      cup_id: "665e5f6354728ad48eff6a9b",
      createdAt: new Date(),
*/

const ResultSchema = new Schema({
  boat_number: {
    type: Number,
    required: true,
  },
  captain_name: {
    type: String,
    required: true,
  },
  temp_captain_name: {
    type: String,
    required: true,
  },
  crew: {
    type: [String],
    required: true,
  },
  team: {
    type: String,
  },
  locality: {
    type: String,
    required: true,
  },
  // where the boat starts from; "-" or missing: not given
  starting_place: {
    type: String,
  },
  fishes: {
    type: [Schema.Types.Mixed],
    required: true,
  },
  competition_id: {
    type: String,
    required: true,
  },
  cup_id: {
    type: String,
  },
  returned: {
    type: Boolean,
    default: false,
  },
  // when the boat was first weighed (catch timeline); null while on the water
  weighed_at: {
    type: Date,
    default: null,
  },
  // Calculated by the server (utils/scoring.js) on every change
  total_points: {
    type: Number,
    default: 0,
  },
  // null while the boat is on the water
  placement: {
    type: Number,
    default: null,
  },
  cup_placement_points: {
    type: Number,
    default: 0,
  },
  cup_participation_points: {
    type: Number,
    default: 0,
  },
  cup_points_total: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// one boat number per competition (signing on two laptops at once)
ResultSchema.index({ competition_id: 1, boat_number: 1 }, { unique: true });
// results are listed per competition and per cup
ResultSchema.index({ cup_id: 1 });

module.exports = Result = mongoose.model("results", ResultSchema);
