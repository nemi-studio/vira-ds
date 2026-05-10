import mongoose from "mongoose";

const categoryField = (defaultVal: number) => ({
  type: Number,
  default: defaultVal,
  min: 0,
  max: 100,
});

const ProjectToleranceSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, unique: true },
  userId:    { type: String, required: true, index: true },
  categories: {
    Colors:     categoryField(0),
    Typography: categoryField(0),
    Size:       categoryField(5),
    Spacing:    categoryField(10),
    Radius:     categoryField(10),
    Motion:     categoryField(20),
    Other:      categoryField(0),
  },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.ProjectTolerance ||
  mongoose.model("ProjectTolerance", ProjectToleranceSchema);
