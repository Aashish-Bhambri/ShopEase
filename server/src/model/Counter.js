import mongoose from "mongoose";

// Atomic sequence numbers (used for human-friendly order numbers).
const counterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 100000 }
});

const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);

export const nextSequence = async (name, session) => {
    const counter = await Counter.findOneAndUpdate(
        { _id: name },
        { $inc: { seq: 1 } },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session }
    );
    return counter.seq;
};

export default Counter;
