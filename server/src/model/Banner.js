import mongoose from "mongoose";

// Homepage hero slides, managed from Admin -> Marketing.
const bannerSchema = new mongoose.Schema(
    {
        title: { type: String, required: [true, "Title is required"], trim: true, maxlength: 120 },
        subtitle: { type: String, trim: true, maxlength: 300 },
        tag: { type: String, trim: true, maxlength: 40 },
        image: { type: String, required: [true, "Image is required"], trim: true },
        ctaText: { type: String, trim: true, default: "Shop now" },
        ctaLink: { type: String, trim: true, default: "/shop" },
        sortOrder: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
        startsAt: { type: Date, default: null },
        endsAt: { type: Date, default: null }
    },
    { timestamps: true }
);

export default mongoose.models.Banner || mongoose.model("Banner", bannerSchema);
