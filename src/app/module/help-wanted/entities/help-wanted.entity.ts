import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type HelpWantedDocument = HydratedDocument<HelpWanted>;

@Schema({ _id: false })
export class HelpWantedImage {
  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  publicId: string;
}

const HelpWantedImageSchema = SchemaFactory.createForClass(HelpWantedImage);

@Schema({ timestamps: true })
export class HelpWanted {
  @Prop({
    unique: true,
    index: true,
  })
  jobId: string;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
  })
  userId?: Types.ObjectId;

  @Prop({
    required: [true, 'Username is required'],
    trim: true,
  })
  username: string;

  @Prop({
    required: [true, 'Email is required'],
    trim: true,
    lowercase: true,
  })
  email: string;

  @Prop({
    required: [false, 'Zipcode is not required'],
    trim: true,
  })
  zipcode?: string;

  @Prop({
    trim: true,
  })
  state?: string;

  @Prop({
    trim: true,
  })
  city?: string;

  @Prop({
    required: [true, 'Category is required'],
    trim: true,
  })
  category: string;

  @Prop({
    type: String,
    trim: true,
    default: null,
  })
  requestedCategory?: string | null;

  @Prop({
    required: [true, 'Budget range is required'],
    trim: true,
  })
  budgetRange: string;

  @Prop({ type: Types.ObjectId, ref: 'ServiceCategory' })
  serviceCategoryId?: Types.ObjectId;

  @Prop({
    type: String,
    trim: true,
    default: null,
  })
  phone?: string | null;

  @Prop({
    required: [true, 'Message is required'],
    trim: true,
  })
  message: string;

  @Prop({
    type: [HelpWantedImageSchema],
    default: [],
  })
  images: HelpWantedImage[];

  @Prop({
    type: String,
    trim: true,
    default: 'active',
  })
  status: 'active' | 'pending';

  @Prop({ default: false })
  isReported: boolean;
}

export const HelpWantedSchema = SchemaFactory.createForClass(HelpWanted);
