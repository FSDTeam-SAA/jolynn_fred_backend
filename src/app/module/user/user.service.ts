import { HttpException, Injectable, OnModuleInit } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InjectModel } from '@nestjs/mongoose';
import { BusinessProfile, User, UserDocument } from './entities/user.entity';
import { Model, Types } from 'mongoose';
import { fileUpload } from 'src/app/helpers/fileUploder';
import { IFilterParams } from 'src/app/helpers/pick';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';
import {
  BusinessService,
  BusinessServiceDocument,
} from '../service/entities/service.entity';
import {
  ServiceCategory,
  ServiceCategoryDocument,
} from '../service-category/entities/service-category.entity';
import { Review, ReviewDocument } from '../reviews/entities/review.entity';
import { Gallary, GallaryDocument } from '../gallary/entities/gallary.entity';
import {
  isReservedUsername,
  normalizeUsername,
  USERNAME_REGEX,
} from 'src/app/helpers/username';
import { Qoute, QouteDocument } from '../qoute/entities/qoute.entity';
import {
  SaveQuote,
  SaveQuoteDocument,
} from '../save-quote/entities/save-quote.entity';
import { Report, ReportDocument } from '../report/entities/report.entity';
import {
  QouteReply,
  QouteReplyDocument,
} from '../qoute/entities/qoute-reply.entity';
import {
  Conversation,
  ConversationDocument,
} from '../message/entities/conversation.entity';
import { Message, MessageDocument } from '../message/entities/message.entity';
import {
  HelpWanted,
  HelpWantedDocument,
} from '../help-wanted/entities/help-wanted.entity';
import {
  JobReport,
  JobReportDocument,
} from '../job-report/entities/job-report.entity';
import {
  SubCategory,
  SubCategoryDocument,
} from '../sub-category/entities/sub-category.entity';
import { Contact, ContactDocument } from '../contact/entities/contact.entity';
import {
  BusinessReferral,
  BusinessReferralDocument,
} from '../business-referral/entities/business-referral.entity';
import {
  BusinessClaim,
  BusinessClaimDocument,
} from '../business-referral/entities/business-claim.entity';
import sendMailer from 'src/app/helpers/sendMailer';
import { createNotificationEmailTemplate } from 'src/app/helpers/template';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { type UserRole } from 'src/app/constants/auth.constants';
import {
  activeBusinessOwnerFilter,
  businessOwnerMembershipFilter,
  getAccountStatus,
  getAvailableRoles,
  getBusinessProfile,
  getDefaultRole,
  getPersonalProfile,
  hasProfileRole,
  toPlainProfile,
} from 'src/app/helpers/account-profile';
import {
  buildLegacyProfileUrl,
  buildPublicProfileUrl,
  buildPublicServiceProfileUrl,
  createBusinessSlug,
  createServiceSlug,
  PUBLIC_SLUG_REGEX,
  resolveUniqueBusinessSlug,
} from 'src/app/helpers/profile-url';

type CreateUserFiles = {
  profilePicture?: Express.Multer.File;
  csvFile?: Express.Multer.File;
};

type ProfileUpdateFiles = {
  profilePicture?: Express.Multer.File;
  backgroundImage?: Express.Multer.File;
};

type DeletableProfileRole = Extract<UserRole, 'user' | 'businessOwner'>;
type CloudinaryAsset = {
  publicId?: string;
  resourceType?: 'image' | 'video' | 'raw';
};

const userSearchAbleFields = [
  'userProfile.firstName',
  'userProfile.lastName',
  'userProfile.phoneNumber',
  'userProfile.country',
  'userProfile.city',
  'userProfile.state',
  'userProfile.address',
  'businessProfile.ownerName',
  'businessProfile.businessName',
  'businessProfile.category',
  'businessProfile.city',
  'businessProfile.state',
  'firstName',
  'lastName',
  'email',
  'username',
  'role',
  'gender',
  'phoneNumber',
  'businessName',
  'category',
  'country',
  'city',
  'state',
  'address',
  'postcode',
  'status',
];

@Injectable()
export class UserService implements OnModuleInit {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(BusinessService.name)
    private readonly serviceModel: Model<BusinessServiceDocument>,
    @InjectModel(ServiceCategory.name)
    private readonly serviceCategoryModel: Model<ServiceCategoryDocument>,
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(Gallary.name)
    private readonly gallaryModel: Model<GallaryDocument>,
    @InjectModel(Qoute.name)
    private readonly qouteModel: Model<QouteDocument>,
    @InjectModel(SaveQuote.name)
    private readonly saveQuoteModel: Model<SaveQuoteDocument>,
    @InjectModel(Report.name)
    private readonly reportModel: Model<ReportDocument>,
    @InjectModel(QouteReply.name)
    private readonly qouteReplyModel: Model<QouteReplyDocument>,
    @InjectModel(Conversation.name)
    private readonly conversationModel: Model<ConversationDocument>,
    @InjectModel(Message.name)
    private readonly messageModel: Model<MessageDocument>,
    @InjectModel(HelpWanted.name)
    private readonly helpWantedModel: Model<HelpWantedDocument>,
    @InjectModel(JobReport.name)
    private readonly jobReportModel: Model<JobReportDocument>,
    @InjectModel(SubCategory.name)
    private readonly subCategoryModel: Model<SubCategoryDocument>,
    @InjectModel(Contact.name)
    private readonly contactModel: Model<ContactDocument>,
    @InjectModel(BusinessReferral.name)
    private readonly businessReferralModel: Model<BusinessReferralDocument>,
    @InjectModel(BusinessClaim.name)
    private readonly businessClaimModel: Model<BusinessClaimDocument>,
  ) {}

  onModuleInit() {
    void this.backfillMissingBusinessSlugs();
  }

  async backfillMissingBusinessSlugs() {
    if (
      typeof this.userModel?.find !== 'function' ||
      typeof this.userModel?.updateOne !== 'function'
    ) {
      return;
    }

    try {
      const ownersMissingSlug = await this.userModel
        .find({
          ...businessOwnerMembershipFilter,
          $or: [
            { 'businessProfile.businessSlug': { $exists: false } },
            { 'businessProfile.businessSlug': null },
            { 'businessProfile.businessSlug': '' },
          ],
        })
        .select(
          '_id username status businessProfile.status businessProfile.businessName businessName',
        )
        .lean();

      for (const owner of ownersMissingSlug) {
        const profile = getBusinessProfile(owner);
        const nameSource =
          profile.businessName || (owner as any).businessName || owner.username;
        if (!nameSource) continue;

        const slug = await resolveUniqueBusinessSlug(
          this.userModel,
          nameSource,
          owner._id,
        );
        const updateSet: Record<string, unknown> = {
          'businessProfile.businessSlug': slug,
        };
        if (!owner.businessProfile?.status && owner.status) {
          updateSet['businessProfile.status'] = owner.status;
        }
        await this.userModel.updateOne(
          { _id: owner._id },
          { $set: updateSet },
        );
      }
    } catch {
      // Avoid failing startup if index/db is unavailable in tests
    }
  }

  private toObjectId(id: string, label = 'user id') {
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpException(`Invalid ${label}`, 400);
    }

    return new Types.ObjectId(id);
  }

  private normalizeAndValidateUsername(username?: string) {
    const normalizedUsername = normalizeUsername(username);

    if (!normalizedUsername) {
      return normalizedUsername;
    }

    if (!USERNAME_REGEX.test(normalizedUsername)) {
      throw new HttpException(
        'Username must be 3-30 characters and can contain lowercase letters, numbers, underscores, or hyphens',
        400,
      );
    }

    if (isReservedUsername(normalizedUsername)) {
      throw new HttpException('This username is not available', 400);
    }

    return normalizedUsername;
  }

  private validatePublicIdentifier(identifier?: string) {
    let decoded = identifier?.trim() ?? '';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const next = decodeURIComponent(decoded);
        if (next === decoded) break;
        decoded = next;
      } catch {
        break;
      }
    }

    const normalized = normalizeUsername(decoded);
    if (!normalized) {
      return normalized;
    }

    const candidate = PUBLIC_SLUG_REGEX.test(normalized)
      ? normalized
      : createBusinessSlug(decoded);

    if (!candidate || !PUBLIC_SLUG_REGEX.test(candidate)) {
      throw new HttpException(
        'Public profile identifier must be 2-100 characters and contain lowercase letters, numbers, underscores, or hyphens',
        400,
      );
    }

    if (isReservedUsername(candidate)) {
      throw new HttpException('This profile URL is not available', 400);
    }

    return candidate;
  }

  private buildDisplayName(user: UserDocument) {
    const businessProfile = getBusinessProfile(user);
    const personalProfile = getPersonalProfile(user);
    const fullName = [personalProfile.firstName, personalProfile.lastName]
      .filter(Boolean)
      .join(' ');
    return (
      businessProfile.businessName ||
      businessProfile.ownerName ||
      fullName ||
      user.username ||
      'Business'
    );
  }

  private async getBusinessReviewSummary(businessOwnerId: Types.ObjectId) {
    const summary = await this.reviewModel.aggregate([
      {
        $match: {
          businessId: businessOwnerId,
        },
      },
      {
        $group: {
          _id: '$businessId',
          totalReviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
          fiveStar: {
            $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] },
          },
          fourStar: {
            $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] },
          },
          threeStar: {
            $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] },
          },
          twoStar: {
            $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] },
          },
          oneStar: {
            $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] },
          },
        },
      },
    ]);

    const item = summary[0];

    return {
      averageRating: item ? Number(item.averageRating.toFixed(1)) : 0,
      totalReviews: item?.totalReviews ?? 0,
      ratingBreakdown: {
        5: item?.fiveStar ?? 0,
        4: item?.fourStar ?? 0,
        3: item?.threeStar ?? 0,
        2: item?.twoStar ?? 0,
        1: item?.oneStar ?? 0,
      },
    };
  }

  private async recordViewedService(
    serviceId: string | undefined,
    ownerId: Types.ObjectId,
  ) {
    if (!serviceId) {
      return null;
    }

    const service = await this.serviceModel
      .findOneAndUpdate(
        {
          _id: this.toObjectId(serviceId, 'service id'),
          ownerId,
        },
        { $inc: { viewCount: 1 } },
        { new: true },
      )
      .select('_id serviceCategoryId viewCount')
      .lean();

    if (!service) {
      throw new HttpException('Service not found for this business owner', 404);
    }

    let categoryViewCount: number | undefined;

    if (service.serviceCategoryId) {
      const category = await this.serviceCategoryModel
        .findOneAndUpdate(
          {
            _id: service.serviceCategoryId,
            status: 'approved',
            isActive: true,
          },
          { $inc: { viewCount: 1 } },
          { new: true },
        )
        .select('_id viewCount')
        .lean();

      categoryViewCount = category?.viewCount;
    }

    return {
      _id: service._id,
      viewCount: service.viewCount ?? 0,
      categoryViewCount,
    };
  }

  private resolveServiceIdBySlug(
    services: BusinessServiceDocument[],
    serviceSlug?: string,
  ) {
    if (!serviceSlug) return undefined;

    const normalizedSlug = createServiceSlug(serviceSlug);
    if (!normalizedSlug) {
      throw new HttpException('Invalid service slug', 400);
    }

    const matches = services.filter(
      (service) => createServiceSlug(service.title) === normalizedSlug,
    );

    if (matches.length === 0) {
      throw new HttpException('Service not found for this business owner', 404);
    }
    if (matches.length > 1) {
      throw new HttpException(
        'Service slug is not unique for this business owner',
        409,
      );
    }

    return matches[0].id;
  }

  private async getPublicBusinessOwnerOrThrow(ownerId: string) {
    const businessOwnerId = this.toObjectId(ownerId, 'business owner id');
    const businessOwner = await this.userModel
      .findById(businessOwnerId)
      .select(
        [
          'firstName',
          'lastName',
          'email',
          'username',
          'phoneNumber',
          'businessName',
          'businessEmail',
          'businessWebsiteUrl',
          'serviceArea',
          'category',
          'serviceCategoryId',
          'country',
          'city',
          'state',
          'address',
          'postcode',
          'profilePicture',
          'backgroundImage',
          'bio',
          'role',
          'roles',
          'status',
          'businessProfile',
          'tag',
          'createdAt',
          'updatedAt',
        ].join(' '),
      );

    if (!businessOwner) {
      throw new HttpException('Business owner not found', 404);
    }

    if (!hasProfileRole(businessOwner, 'businessOwner')) {
      throw new HttpException('Business owner not found', 404);
    }

    if (getBusinessProfile(businessOwner).status !== 'active') {
      throw new HttpException('Business owner is not active', 404);
    }

    return businessOwner;
  }

  private async ensureUniqueUserFields(
    payload: Partial<CreateUserDto | UpdateUserDto>,
    currentUserId?: string,
  ) {
    if (payload.email) {
      const existingUser = await this.userModel.findOne({
        email: payload.email.toLowerCase(),
        ...(currentUserId ? { _id: { $ne: currentUserId } } : {}),
      });

      if (existingUser) {
        throw new HttpException('User already exists with this email', 400);
      }
    }

    if (payload.username) {
      const existingUser = await this.userModel.findOne({
        username: this.normalizeAndValidateUsername(payload.username),
        ...(currentUserId ? { _id: { $ne: currentUserId } } : {}),
      });

      if (existingUser) {
        throw new HttpException('Username is already taken', 400);
      }
    }
  }

  private getEmailsFromCsv(file: Express.Multer.File): string[] {
    if (!file?.buffer?.length) {
      throw new HttpException('No valid CSV file provided', 400);
    }

    const isCsv =
      file.mimetype === 'text/csv' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.originalname?.toLowerCase().endsWith('.csv');

    if (!isCsv) {
      throw new HttpException('Only CSV files are allowed', 400);
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const lines = file.buffer
      .toString('utf8')
      .split(/\r?\n/)
      .map((value) => value.trim().replace(/^"|"$/g, ''))
      .filter(Boolean);

    if (!lines.length || lines[0].toLowerCase() !== 'email') {
      throw new HttpException('CSV first row must be email', 400);
    }

    const emails = lines.slice(1).map((email) => email.toLowerCase());

    if (!emails.length) {
      throw new HttpException('CSV must contain at least one email', 400);
    }

    const invalidEmail = emails.find((email) => !emailRegex.test(email));
    if (invalidEmail) {
      throw new HttpException(`Invalid email in CSV: ${invalidEmail}`, 400);
    }

    return [...new Set(emails)];
  }

  async createUser(
    createUserDto: CreateUserDto,
    files?: CreateUserFiles | Express.Multer.File,
  ) {
    const payload = Object.fromEntries(
      Object.entries(createUserDto).filter(
        ([, value]) => value !== undefined && value !== '',
      ),
    ) as CreateUserDto & { fullName?: string };

    const profilePicture =
      files && 'buffer' in files ? files : files?.profilePicture;
    const csvFile = files && 'buffer' in files ? undefined : files?.csvFile;

    if (csvFile) {
      const emails = this.getEmailsFromCsv(csvFile);
      const existingUsers = await this.userModel
        .find({ email: { $in: emails } })
        .select('email');
      const existingEmails = new Set(
        existingUsers.map((user) => user.email.toLowerCase()),
      );
      const users = emails
        .filter((email) => !existingEmails.has(email))
        .map((email) => ({
          ...payload,
          email,
        }));

      if (!users.length) {
        throw new HttpException('All CSV users already exist', 400);
      }

      return this.userModel.insertMany(users);
    }

    if (!payload.email) {
      throw new HttpException('Email is required', 400);
    }

    if (payload.email) {
      payload.email = payload.email.toLowerCase();
    }
    if (payload.username) {
      payload.username = this.normalizeAndValidateUsername(payload.username);
    }

    await this.ensureUniqueUserFields(payload);

    if (profilePicture) {
      const uploadedFile = await fileUpload.uploadToCloudinary(profilePicture);
      payload.profilePicture = uploadedFile.url;
    }

    const createdUser = await this.userModel.create(payload);
    return createdUser;
  }

  async getAllUser(params: IFilterParams, options: IOptions) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const { role, status, ...otherParams } = params;
    const baseConditions = buildWhereConditions(
      otherParams,
      userSearchAbleFields,
    );
    const andConditions: Record<string, unknown>[] = [baseConditions];
    if (role) {
      andConditions.push({
        $or: [{ roles: role }, { role }],
      });
    }
    if (status) {
      andConditions.push({
        $or: [
          { accountStatus: status },
          { 'businessProfile.status': status },
          { accountStatus: { $exists: false }, status },
        ],
      });
    }
    const whereConditions = { $and: andConditions };

    const total = await this.userModel.countDocuments(whereConditions);
    const users = await this.userModel
      .find(whereConditions)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder } as any);

    return {
      meta: {
        page,
        limit,
        total,
      },
      data: users,
    };
  }

  async getSingleUser(id: string) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    return user;
  }

  async getPublicBusinessOverview(ownerId: string, serviceId?: string) {
    const businessOwner = await this.getPublicBusinessOwnerOrThrow(ownerId);
    const businessOwnerId = this.toObjectId(ownerId, 'business owner id');
    const [viewedService, reviewSummary, primaryService] = await Promise.all([
      this.recordViewedService(serviceId, businessOwnerId),
      this.getBusinessReviewSummary(businessOwnerId),
      typeof this.serviceModel?.findOne === 'function'
        ? this.serviceModel
            .findOne({ ownerId: businessOwnerId, status: 'active' })
            .sort({ createdAt: -1 })
            .select('title description logo serviceCategoryId')
            .lean()
        : Promise.resolve(null),
    ]);
    const profile = getBusinessProfile(businessOwner);
    const resolvedBusinessName =
      profile.businessName || businessOwner.username || 'Business';
    const resolvedCategory = profile.category || primaryService?.title;
    const resolvedServiceCategoryId =
      profile.serviceCategoryId ?? primaryService?.serviceCategoryId;
    const resolvedBio = profile.bio || primaryService?.description;
    const resolvedProfilePicture =
      profile.profilePicture || primaryService?.logo?.url;

    return {
      ownerId: businessOwner.id,
      displayName: this.buildDisplayName(businessOwner),
      businessName: resolvedBusinessName,
      category: resolvedCategory,
      serviceCategoryId: resolvedServiceCategoryId,
      bio: resolvedBio,
      serviceArea: profile.serviceArea,
      phoneNumber: profile.phoneNumber,
      businessEmail: profile.businessEmail,
      email: profile.businessEmail,
      businessWebsiteUrl: profile.businessWebsiteUrl,
      country: profile.country,
      city: profile.city,
      state: profile.state,
      address: profile.address,
      postcode: profile.postcode,
      profilePicture: resolvedProfilePicture,
      backgroundImage: profile.backgroundImage,
      ownerName: profile.ownerName,
      username: businessOwner.username,
      ...(profile.businessSlug || createBusinessSlug(resolvedBusinessName)
        ? {
            businessSlug:
              profile.businessSlug ||
              createBusinessSlug(resolvedBusinessName) ||
              undefined,
          }
        : {}),
      role: 'businessOwner',
      status: profile.status,
      isReported: profile.isReported ?? false,
      rating: reviewSummary.averageRating,
      totalReviews: reviewSummary.totalReviews,
      reviewSummary,
      viewedService,
      createdAt: businessOwner.get('createdAt'),
      updatedAt: businessOwner.get('updatedAt'),
    };
  }

  async updateUser(
    id: string,
    updateUserDto: UpdateUserDto,
    file?: Express.Multer.File,
  ) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }

    if (updateUserDto.status === 'rejected') {
      const accountId = this.toObjectId(id);
      const rejectionReason = updateUserDto.reason;
      if (user.email) {
        this.sendAdminActionEmail(user, 'account rejection', rejectionReason);
      }

      await this.deletePersonalProfileData(user, accountId);
      await this.deleteBusinessProfileData(user, accountId);
      await this.removeFinalAccountReferences(accountId);
      await this.userModel.findByIdAndDelete(accountId);

      return {
        _id: id,
        email: user.email,
        status: 'rejected',
        deleted: true,
      };
    }
    if (file) {
      const uploadedFile = await fileUpload.uploadToCloudinary(file);
      updateUserDto.profilePicture = uploadedFile.url;
    }
    if (updateUserDto.email) {
      updateUserDto.email = updateUserDto.email.toLowerCase();
    }
    if (updateUserDto.username) {
      updateUserDto.username = this.normalizeAndValidateUsername(
        updateUserDto.username,
      );
    }

    await this.ensureUniqueUserFields(updateUserDto, id);

    const rejectionReason = updateUserDto.reason;
    const businessProfile = getBusinessProfile(user);
    const isBusinessProfileUpdate = hasProfileRole(user, 'businessOwner');
    const shouldNotifyRejection =
      updateUserDto.status === 'rejected' &&
      (isBusinessProfileUpdate
        ? businessProfile.status !== 'rejected'
        : getAccountStatus(user) !== 'rejected');
    const shouldNotifyBusinessApproval =
      isBusinessProfileUpdate &&
      businessProfile.status === 'pending' &&
      updateUserDto.status === 'active';
    delete updateUserDto.reason;
    const updatePayload: Record<string, unknown> = { ...updateUserDto };
    if (isBusinessProfileUpdate) {
      const businessFields = [
        'businessName',
        'businessEmail',
        'businessWebsiteUrl',
        'serviceArea',
        'category',
        'phoneNumber',
        'country',
        'city',
        'state',
        'address',
        'postcode',
        'profilePicture',
        'backgroundImage',
        'bio',
        'stripeAccountId',
      ];
      for (const field of businessFields) {
        if (updatePayload[field] !== undefined) {
          updatePayload[`businessProfile.${field}`] = updatePayload[field];
          delete updatePayload[field];
        }
      }
    }
    if (updateUserDto.status) {
      if (isBusinessProfileUpdate) {
        updatePayload['businessProfile.status'] = updateUserDto.status;
      } else {
        updatePayload.accountStatus = updateUserDto.status;
      }
      delete updatePayload.status;
    }
    if (isBusinessProfileUpdate && !user.businessProfile) {
      const migratedBusinessProfile = {
        ...businessProfile,
      } as Record<string, unknown>;
      for (const [field, value] of Object.entries(updatePayload)) {
        if (field.startsWith('businessProfile.')) {
          migratedBusinessProfile[field.slice('businessProfile.'.length)] =
            value;
          delete updatePayload[field];
        }
      }
      updatePayload.businessProfile = migratedBusinessProfile;
    }

    const updatedUser = await this.userModel.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true },
    );

    if (shouldNotifyRejection) {
      this.sendAdminActionEmail(user, 'account rejection', rejectionReason);
    }

    if (shouldNotifyBusinessApproval) {
      void sendMailer(
        user.email,
        'Your business has been approved!',
        createNotificationEmailTemplate({
          heading: 'Your business has been approved!',
          subheading: 'Your business profile is now live on Jolynn.',
          greetingName:
            businessProfile.ownerName ||
            businessProfile.businessName ||
            'there',
          introText:
            'Your business profile has been approved and is now visible on the platform.',
          details: [
            ...(businessProfile.businessName
              ? [
                  {
                    label: 'Business Name',
                    value: businessProfile.businessName,
                  },
                ]
              : []),
          ],
          noteTitle: 'What happens next?',
          noteText:
            'You can now manage your business profile, services, gallery, and customer requests from your account.',
        }),
      ).catch((error) => {
        console.error('Failed to send business approval email:', error);
      });
    }

    return updatedUser;
  }

  private sendAdminActionEmail(
    user: UserDocument,
    action:
      | 'account deletion'
      | 'user profile deletion'
      | 'business profile deletion'
      | 'account rejection',
    reason?: string,
  ) {
    const isAccountDeletion = action === 'account deletion';
    const isUserProfileDeletion = action === 'user profile deletion';
    const isRejection = action === 'account rejection';
    const personalProfile = getPersonalProfile(user);
    const businessProfile = getBusinessProfile(user);
    const details = [
      ...(businessProfile.businessName
        ? [{ label: 'Business Name', value: businessProfile.businessName }]
        : []),
      ...(reason ? [{ label: 'Reason', value: reason }] : []),
    ];

    void sendMailer(
      user.email,
      isRejection
        ? 'Your account application was rejected'
        : isAccountDeletion
          ? 'Your account has been deleted'
          : isUserProfileDeletion
            ? 'Your personal profile has been deleted'
            : 'Your business profile has been deleted',
      createNotificationEmailTemplate({
        heading: isRejection
          ? 'Account Application Rejected'
          : isAccountDeletion
            ? 'Account Deleted'
            : isUserProfileDeletion
              ? 'Personal Profile Deleted'
              : 'Business Profile Deleted',
        subheading: isRejection
          ? 'Your account application was not approved by the Jolynn team.'
          : isAccountDeletion
            ? 'Your account is no longer available on Jolynn.'
            : isUserProfileDeletion
              ? 'Your personal profile is no longer active on Jolynn.'
              : 'Your business profile is no longer active on Jolynn.',
        greetingName:
          personalProfile.firstName ||
          businessProfile.ownerName ||
          businessProfile.businessName ||
          'there',
        introText: isRejection
          ? 'Your account application was rejected by an administrator or the support team.'
          : isAccountDeletion
            ? 'Your account was deleted by an administrator or the support team.'
            : isUserProfileDeletion
              ? 'Your personal profile and its related data were deleted by an administrator or the support team. Any remaining business profile stays active.'
              : 'Your business profile and its related business data were deleted by an administrator or the support team. Any remaining personal profile stays active.',
        details,
        noteTitle: 'Need help?',
        noteText:
          'Please contact our support team if you believe this action was taken in error.',
      }),
    ).catch((error) => {
      console.error(`Failed to send ${action} email:`, error);
    });
  }

  private getDeletionRole(
    user: UserDocument,
    requestedRole?: DeletableProfileRole,
  ): DeletableProfileRole {
    if (requestedRole) {
      if (!hasProfileRole(user, requestedRole)) {
        throw new HttpException('Profile not found', 404);
      }
      return requestedRole;
    }

    const availableProfiles = getAvailableRoles(user).filter(
      (role): role is DeletableProfileRole =>
        role === 'user' || role === 'businessOwner',
    );
    if (availableProfiles.length !== 1) {
      throw new HttpException(
        'profileRole is required when the account has multiple profiles',
        400,
      );
    }
    return availableProfiles[0];
  }

  private getProfileImagePublicIds(
    user: UserDocument,
    profileRole: DeletableProfileRole,
  ) {
    const targetProfile =
      profileRole === 'user'
        ? getPersonalProfile(user)
        : getBusinessProfile(user);
    const otherProfile =
      profileRole === 'user'
        ? getBusinessProfile(user)
        : getPersonalProfile(user);
    const otherRole: DeletableProfileRole =
      profileRole === 'user' ? 'businessOwner' : 'user';
    const otherUrls = hasProfileRole(user, otherRole)
      ? new Set([otherProfile.profilePicture, otherProfile.backgroundImage])
      : new Set<string | undefined>();

    return [targetProfile.profilePicture, targetProfile.backgroundImage]
      .filter((url): url is string => Boolean(url) && !otherUrls.has(url))
      .map((url) => fileUpload.getCloudinaryPublicIdFromUrl(url))
      .filter((publicId): publicId is string => Boolean(publicId));
  }

  private async deleteCloudinaryAssets(assets: CloudinaryAsset[]) {
    const uniqueAssets = [
      ...new Map(
        assets
          .filter((asset) => Boolean(asset.publicId))
          .map((asset) => [
            `${asset.resourceType ?? 'image'}:${asset.publicId}`,
            asset,
          ]),
      ).values(),
    ];

    await Promise.allSettled(
      uniqueAssets.map((asset) =>
        fileUpload.deleteResourceFromCloudinary(
          asset.publicId!,
          asset.resourceType,
        ),
      ),
    );
  }

  private async deleteConversations(
    accountId: Types.ObjectId,
    profileRole: DeletableProfileRole,
  ) {
    const field = profileRole === 'user' ? 'userId' : 'businessOwnerId';
    const conversations = await this.conversationModel
      .find({ [field]: accountId })
      .select('_id');
    const conversationIds = conversations.map(
      (conversation) => conversation._id,
    );
    const messages = conversationIds.length
      ? await this.messageModel
          .find({ conversationId: { $in: conversationIds } })
          .select('attachments')
      : [];

    await this.deleteCloudinaryAssets(
      messages.flatMap((message) =>
        message.attachments.flatMap<CloudinaryAsset>((attachment) => {
          if (attachment.mimetype.startsWith('image/')) {
            return [
              {
                publicId: attachment.public_id,
                resourceType: 'image' as const,
              },
            ];
          }
          if (attachment.mimetype.startsWith('video/')) {
            return [
              {
                publicId: attachment.public_id,
                resourceType: 'video' as const,
              },
            ];
          }
          return [
            { publicId: attachment.public_id, resourceType: 'raw' as const },
            { publicId: attachment.public_id, resourceType: 'image' as const },
          ];
        }),
      ),
    );

    if (conversationIds.length) {
      await this.messageModel.deleteMany({
        conversationId: { $in: conversationIds },
      });
    }
    await this.conversationModel.deleteMany({ [field]: accountId });
  }

  private async deleteQuotes(
    accountId: Types.ObjectId,
    profileRole: DeletableProfileRole,
  ) {
    const field = profileRole === 'user' ? 'userId' : 'businessOwnerId';
    const quotes = await this.qouteModel
      .find({ [field]: accountId })
      .select('_id');
    const quoteIds = quotes.map((quote) => quote._id);

    if (quoteIds.length) {
      await this.qouteReplyModel.deleteMany({ qouteId: { $in: quoteIds } });
    }
    await this.qouteModel.deleteMany({ [field]: accountId });
  }

  private async deletePersonalProfileData(
    user: UserDocument,
    accountId: Types.ObjectId,
  ) {
    const helpWantedPosts = await this.helpWantedModel
      .find({ userId: accountId })
      .select('_id images');
    const helpWantedIds = helpWantedPosts.map((post) => post._id);

    await this.deleteCloudinaryAssets([
      ...this.getProfileImagePublicIds(user, 'user').map((publicId) => ({
        publicId,
      })),
      ...helpWantedPosts.flatMap((post) =>
        post.images.map((image) => ({ publicId: image.publicId })),
      ),
    ]);
    await Promise.all([
      this.deleteQuotes(accountId, 'user'),
      this.deleteConversations(accountId, 'user'),
    ]);
    await Promise.all([
      this.reviewModel.deleteMany({
        reviewerId: accountId,
        sourceReferralId: { $exists: false },
      }),
      this.reviewModel.updateMany(
        { reviewerId: accountId, sourceReferralId: { $exists: true } },
        {
          $set: { reviewerName: 'Community member' },
          $unset: { reviewerId: 1, reviewerAvatar: 1 },
        },
      ),
      this.businessReferralModel.updateMany(
        { referredByUserId: accountId },
        {
          $set: { referrerName: 'Community member' },
          $unset: { referredByUserId: 1, referrerAvatar: 1 },
        },
      ),
      this.saveQuoteModel.deleteMany({ userId: accountId }),
      this.reportModel.deleteMany({ userId: accountId }),
      this.jobReportModel.deleteMany({
        $or: [
          { userId: accountId },
          ...(helpWantedIds.length
            ? [{ helpWantedId: { $in: helpWantedIds } }]
            : []),
        ],
      }),
      this.helpWantedModel.deleteMany({ userId: accountId }),
      this.serviceCategoryModel.updateMany(
        { requestedByUserId: accountId, source: 'help_wanted' },
        { $unset: { requestedByUserId: 1 } },
      ),
    ]);
  }

  private async deleteBusinessProfileData(
    user: UserDocument,
    accountId: Types.ObjectId,
  ) {
    const [services, galleries, linkedReferrals] = await Promise.all([
      this.serviceModel.find({ ownerId: accountId }).select('_id logo'),
      this.gallaryModel.find({ userId: accountId }).select('images'),
      this.businessReferralModel
        .find({ claimedByUserId: accountId, claimStatus: 'claimed' })
        .select('_id image images'),
    ]);
    const serviceIds = services.map((service) => service._id);
    const referralIds = linkedReferrals.map((referral) => referral._id);

    await this.deleteCloudinaryAssets([
      ...this.getProfileImagePublicIds(user, 'businessOwner').map(
        (publicId) => ({ publicId }),
      ),
      ...services.map((service) => ({ publicId: service.logo?.publicId })),
      ...galleries.flatMap((gallery) =>
        gallery.images.map((image) => ({ publicId: image.publicId })),
      ),
      ...linkedReferrals.flatMap((referral) =>
        (referral.images?.length
          ? referral.images
          : referral.image
            ? [referral.image]
            : []
        ).map((image) => ({ publicId: image.publicId })),
      ),
    ]);
    await Promise.all([
      this.deleteQuotes(accountId, 'businessOwner'),
      this.deleteConversations(accountId, 'businessOwner'),
    ]);
    await Promise.all([
      serviceIds.length
        ? this.subCategoryModel.deleteMany({ serviceId: { $in: serviceIds } })
        : Promise.resolve(),
      this.serviceModel.deleteMany({ ownerId: accountId }),
      this.gallaryModel.deleteMany({ userId: accountId }),
      this.reviewModel.deleteMany({ businessId: accountId }),
      referralIds.length
        ? this.businessClaimModel.deleteMany({
            referralId: { $in: referralIds },
          })
        : Promise.resolve(),
      referralIds.length
        ? this.businessReferralModel.deleteMany({
            _id: { $in: referralIds },
          })
        : Promise.resolve(),
      this.saveQuoteModel.deleteMany({ businessOwnerId: accountId }),
      this.reportModel.deleteMany({ ownerId: accountId }),
      this.serviceCategoryModel.updateMany(
        {
          requestedByUserId: accountId,
          source: { $in: ['business_registration', 'service_creation'] },
        },
        { $unset: { requestedByUserId: 1 } },
      ),
    ]);
  }

  private async removeFinalAccountReferences(accountId: Types.ObjectId) {
    await Promise.all([
      this.qouteReplyModel.deleteMany({
        $or: [{ senderId: accountId }, { recipientId: accountId }],
      }),
      this.messageModel.deleteMany({
        $or: [{ senderId: accountId }, { recipientId: accountId }],
      }),
      this.reviewModel.updateMany(
        { 'reply.repliedById': accountId },
        { $unset: { reply: 1 } },
      ),
      this.contactModel.updateMany(
        { repliedById: accountId },
        {
          $set: { isReplied: false },
          $unset: {
            repliedById: 1,
            repliedAt: 1,
            replySubject: 1,
            replyDescription: 1,
          },
        },
      ),
      this.serviceCategoryModel.updateMany(
        { requestedByUserId: accountId },
        { $unset: { requestedByUserId: 1 } },
      ),
      this.serviceCategoryModel.updateMany(
        { approvedByAdminId: accountId },
        { $unset: { approvedByAdminId: 1 } },
      ),
      this.serviceCategoryModel.updateMany(
        { rejectedByAdminId: accountId },
        { $unset: { rejectedByAdminId: 1 } },
      ),
    ]);
  }

  private buildProfileUnset(
    user: UserDocument,
    profileRole: DeletableProfileRole,
  ) {
    const sharedLegacyFields = {
      phoneNumber: 1,
      country: 1,
      city: 1,
      state: 1,
      address: 1,
      postcode: 1,
      profilePicture: 1,
      backgroundImage: 1,
      bio: 1,
    };

    if (profileRole === 'user') {
      return {
        userProfile: 1,
        firstName: 1,
        lastName: 1,
        gender: 1,
        dateOfBirth: 1,
        tag: 1,
        ...(user.businessProfile ? sharedLegacyFields : {}),
      };
    }

    return {
      businessProfile: 1,
      businessName: 1,
      businessEmail: 1,
      businessWebsiteUrl: 1,
      serviceArea: 1,
      category: 1,
      requestedCategory: 1,
      serviceCategoryId: 1,
      isReported: 1,
      stripeAccountId: 1,
      ...(user.userProfile ? sharedLegacyFields : {}),
    };
  }

  private async deleteProfile(
    id: string,
    profileRole: DeletableProfileRole | undefined,
    reason?: string,
    notifyUser = false,
  ) {
    const accountId = this.toObjectId(id);
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    const resolvedRole = this.getDeletionRole(user, profileRole);
    const remainingRoles = getAvailableRoles(user).filter(
      (role) => role !== resolvedRole,
    );
    const remainingProfileRoles = remainingRoles.filter(
      (role) => role === 'user' || role === 'businessOwner',
    );

    if (remainingProfileRoles.length) {
      if (resolvedRole === 'user') {
        await this.deletePersonalProfileData(user, accountId);
      } else {
        await this.deleteBusinessProfileData(user, accountId);
      }
    } else {
      await this.deletePersonalProfileData(user, accountId);
      await this.deleteBusinessProfileData(user, accountId);
      await this.removeFinalAccountReferences(accountId);
    }

    const updatedUser = remainingRoles.length
      ? await this.userModel.findByIdAndUpdate(
          accountId,
          {
            $set: {
              roles: remainingRoles,
              role: user.role === resolvedRole ? remainingRoles[0] : user.role,
              defaultRole:
                getDefaultRole(user) === resolvedRole
                  ? remainingRoles[0]
                  : getDefaultRole(user),
            },
            $unset: this.buildProfileUnset(user, resolvedRole),
          },
          { new: true, runValidators: true },
        )
      : await this.userModel.findByIdAndDelete(accountId);

    if (notifyUser) {
      this.sendAdminActionEmail(
        user,
        remainingRoles.length
          ? resolvedRole === 'user'
            ? 'user profile deletion'
            : 'business profile deletion'
          : 'account deletion',
        reason,
      );
    }

    return {
      user: updatedUser,
      deletedProfile: resolvedRole,
      accountDeleted: remainingRoles.length === 0,
    };
  }

  async deleteOwnProfile(id: string, profileRole: UserRole) {
    if (profileRole !== 'user' && profileRole !== 'businessOwner') {
      throw new HttpException(
        'Only user and business profiles can be deleted',
        403,
      );
    }
    return this.deleteProfile(id, profileRole);
  }

  async deleteUser(
    id: string,
    reason?: string,
    profileRole?: DeletableProfileRole | 'all',
  ) {
    if (profileRole && profileRole !== 'all') {
      return this.deleteProfile(id, profileRole, reason, true);
    }

    const accountId = this.toObjectId(id);
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }

    if (!profileRole) {
      const availableProfiles = getAvailableRoles(user).filter(
        (role): role is DeletableProfileRole =>
          role === 'user' || role === 'businessOwner',
      );
      if (availableProfiles.length > 1) {
        throw new HttpException(
          'profileRole is required when the account has multiple profiles',
          400,
        );
      }
    }

    await this.deletePersonalProfileData(user, accountId);
    await this.deleteBusinessProfileData(user, accountId);
    await this.removeFinalAccountReferences(accountId);
    await this.userModel.findByIdAndDelete(accountId);

    if (user.email) {
      this.sendAdminActionEmail(user, 'account deletion', reason);
    }

    return {
      user: null,
      deletedProfile: 'all',
      accountDeleted: true,
    };
  }

  async getProfile(id: string, activeRole: UserRole) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }

    if (activeRole !== 'admin' && !hasProfileRole(user, activeRole)) {
      throw new HttpException('Profile not found', 404);
    }

    const profile =
      activeRole === 'businessOwner'
        ? toPlainProfile(getBusinessProfile(user))
        : toPlainProfile(getPersonalProfile(user));
    if (activeRole === 'businessOwner') {
      const businessProfile = profile as BusinessProfile;
      const personalProfile = getPersonalProfile(user);
      if (!businessProfile.postcode && personalProfile.postcode) {
        businessProfile.postcode = personalProfile.postcode;
      }
      if (!businessProfile.profilePicture && personalProfile.profilePicture) {
        businessProfile.profilePicture = personalProfile.profilePicture;
      }
      if (!businessProfile.businessSlug && businessProfile.businessName) {
        businessProfile.businessSlug =
          createBusinessSlug(businessProfile.businessName) || undefined;
      }
    }

    return {
      ...profile,
      id: user.id,
      email: user.email,
      username: user.username,
      emailVerified: user.emailVerified,
      role: activeRole,
      roles: getAvailableRoles(user),
      defaultRole: getDefaultRole(user),
      accountStatus: getAccountStatus(user),
      profile,
    };
  }

  async updateMyProfile(
    id: string,
    activeRole: UserRole,
    updateProfileDto: UpdateProfileDto,
    files?: ProfileUpdateFiles,
  ) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    if (activeRole !== 'admin' && !hasProfileRole(user, activeRole)) {
      throw new HttpException('Profile not found', 404);
    }

    const uploadedFields: Record<string, unknown> = {};
    if (files?.profilePicture) {
      const uploadedFile = await fileUpload.uploadToCloudinary(
        files.profilePicture,
      );
      uploadedFields.profilePicture = uploadedFile.url;
    }
    if (files?.backgroundImage) {
      const uploadedFile = await fileUpload.uploadToCloudinary(
        files.backgroundImage,
      );
      uploadedFields.backgroundImage = uploadedFile.url;
    }

    const incomingFields = {
      ...updateProfileDto,
      ...uploadedFields,
    } as Record<string, unknown>;
    delete incomingFields.profilePicture;
    delete incomingFields.backgroundImage;

    const personalFields = new Set([
      'firstName',
      'lastName',
      'gender',
      'phoneNumber',
      'country',
      'city',
      'state',
      'address',
      'postcode',
      'bio',
      'dateOfBirth',
      'tag',
    ]);
    const businessFields = new Set([
      'businessName',
      'ownerName',
      'businessEmail',
      'businessWebsiteUrl',
      'serviceArea',
      'phoneNumber',
      'country',
      'city',
      'state',
      'address',
      'postcode',
      'bio',
    ]);
    const targetProfile =
      activeRole === 'businessOwner' ? 'businessProfile' : 'userProfile';
    const allowedFields =
      activeRole === 'businessOwner' ? businessFields : personalFields;
    const replacementProfile: Record<string, unknown> = {};

    for (const [field, value] of Object.entries(incomingFields)) {
      if (allowedFields.has(field) && value !== undefined) {
        replacementProfile[field] =
          field === 'businessEmail' && typeof value === 'string'
            ? value.toLowerCase()
            : value;
      }
    }

    for (const [field, value] of Object.entries(uploadedFields)) {
      replacementProfile[field] = value;
    }

    if (activeRole === 'businessOwner') {
      const currentProfile = getBusinessProfile(user) as Record<
        string,
        unknown
      >;
      const internalFields = [
        'sourceReferralId',
        'businessSlug',
        'category',
        'requestedCategory',
        'serviceCategoryId',
        'status',
        'isReported',
        'stripeAccountId',
      ];
      for (const field of internalFields) {
        if (currentProfile[field] !== undefined) {
          replacementProfile[field] = currentProfile[field];
        }
      }
      if (
        typeof replacementProfile.businessName === 'string' &&
        replacementProfile.businessName.trim() &&
        typeof this.userModel?.exists === 'function' &&
        (!replacementProfile.businessSlug ||
          currentProfile.businessName !== replacementProfile.businessName)
      ) {
        replacementProfile.businessSlug = await resolveUniqueBusinessSlug(
          this.userModel,
          replacementProfile.businessName,
          id,
        );
      }
    }

    const result = await this.userModel.findByIdAndUpdate(
      id,
      { $set: { [targetProfile]: replacementProfile } },
      { new: true, runValidators: true },
    );
    if (!result) {
      throw new HttpException('User not found', 404);
    }

    return this.getProfile(id, activeRole);
  }

  async getPublicBusinessProfileByUsername(
    username: string,
    serviceId?: string,
    serviceSlug?: string,
  ) {
    const normalizedIdentifier = this.validatePublicIdentifier(username);
    if (!normalizedIdentifier) {
      throw new HttpException('Business profile not found', 404);
    }

    let businessOwner = await this.userModel.findOne({
      $and: [{ username: normalizedIdentifier }, activeBusinessOwnerFilter],
    });

    if (!businessOwner) {
      businessOwner = await this.userModel.findOne({
        $and: [
          { 'businessProfile.businessSlug': normalizedIdentifier },
          activeBusinessOwnerFilter,
        ],
      });
    }

    if (!businessOwner && typeof this.userModel?.find === 'function') {
      const compactTarget = normalizedIdentifier.replace(/[^a-z0-9]/g, '');
      const candidates = await this.userModel.find(activeBusinessOwnerFilter);
      businessOwner =
        candidates.find((candidate) => {
          const candidateProfile = getBusinessProfile(candidate);
          const candidateName =
            candidateProfile.businessName || (candidate as any).businessName;
          return (
            createBusinessSlug(candidateName) === normalizedIdentifier ||
            createBusinessSlug(candidate.username) === normalizedIdentifier
          );
        }) ??
        (compactTarget.length >= 2
          ? candidates.find((candidate) => {
              const candidateProfile = getBusinessProfile(candidate);
              const candidateName =
                candidateProfile.businessName ||
                (candidate as any).businessName ||
                candidate.username ||
                '';
              return (
                candidateName.toLowerCase().replace(/[^a-z0-9]/g, '') ===
                compactTarget
              );
            }) ?? null
          : null);
    }

    if (
      !businessOwner &&
      typeof this.businessReferralModel?.findOne === 'function'
    ) {
      let referral = await this.businessReferralModel.findOne({
        listingStatus: 'published',
        slug: normalizedIdentifier,
      });

      if (!referral && typeof this.businessReferralModel?.find === 'function') {
        const compactTarget = normalizedIdentifier.replace(/[^a-z0-9]/g, '');
        const publishedReferrals = await this.businessReferralModel
          .find({ listingStatus: 'published' })
          .sort({ createdAt: -1 });
        referral =
          publishedReferrals.find(
            (item) =>
              createBusinessSlug(item.businessName) === normalizedIdentifier,
          ) ??
          (compactTarget.length >= 2
            ? publishedReferrals.find(
                (item) =>
                  (item.businessName || '')
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '') === compactTarget,
              ) ?? null
            : null);
      }

      if (referral) {
        if (referral.claimStatus === 'claimed' && referral.claimedByUserId) {
          businessOwner = await this.userModel.findById(
            referral.claimedByUserId,
          );
        }
        if (!businessOwner && referral.slug) {
          return {
            listingType: 'referred' as const,
            referralSlug: referral.slug,
            redirectTo: `/business-referrals/${encodeURIComponent(referral.slug)}`,
          };
        }
      }
    }

    if (!businessOwner) {
      throw new HttpException('Business profile not found', 404);
    }

    const businessOwnerId = this.toObjectId(
      businessOwner.id,
      'business owner id',
    );
    const [services, galleryItems, reviewSummary, claimedReferral] =
      await Promise.all([
        this.serviceModel
          .find({ ownerId: businessOwnerId })
          .populate(
            'subcategories',
            'serviceId subcategory createdAt updatedAt',
          )
          .select('title description logo viewCount createdAt')
          .sort({ createdAt: -1 }),
        this.gallaryModel
          .find({ userId: businessOwnerId })
          .sort({ createdAt: -1 }),
        this.getBusinessReviewSummary(businessOwnerId),
        this.businessReferralModel.findOne({
          claimedByUserId: businessOwnerId,
          claimStatus: 'claimed',
          listingStatus: 'published',
        }),
      ]);

    const resolvedServiceId =
      serviceId || this.resolveServiceIdBySlug(services, serviceSlug);
    const viewedService = await this.recordViewedService(
      resolvedServiceId,
      businessOwnerId,
    );
    const viewedServiceTitle = resolvedServiceId
      ? services.find((service) => service.id === resolvedServiceId)?.title
      : undefined;

    const profile = getBusinessProfile(businessOwner);
    const totalGalleryImages = galleryItems.reduce(
      (count, item) => count + item.images.length,
      0,
    );
    const publicSlug = profile.businessSlug || businessOwner.username;
    const profileUrl = serviceSlug
      ? buildPublicServiceProfileUrl(publicSlug, viewedServiceTitle)!
      : buildPublicProfileUrl(publicSlug)!;
    const legacyProfileUrl = buildLegacyProfileUrl(
      businessOwner.id,
      resolvedServiceId,
    );

    const primaryService = services[0];
    const resolvedBusinessName =
      profile.businessName || businessOwner.username || 'Business';
    const resolvedCategory = profile.category || primaryService?.title;
    const resolvedServiceCategoryId =
      profile.serviceCategoryId ?? primaryService?.serviceCategoryId;
    const resolvedBio = profile.bio || primaryService?.description;
    const resolvedProfilePicture =
      profile.profilePicture || primaryService?.logo?.url;

    return {
      profileUrl,
      legacyProfileUrl,
      profile: {
        id: businessOwner.id,
        ownerId: businessOwner.id,
        username: businessOwner.username,
        ...(profile.businessSlug ? { businessSlug: profile.businessSlug } : {}),
        displayName: this.buildDisplayName(businessOwner),
        profileUrl,
        businessName: resolvedBusinessName,
        ownerName: profile.ownerName,
        profilePicture: resolvedProfilePicture,
        backgroundImage: profile.backgroundImage,
        bio: resolvedBio,
        category: resolvedCategory,
        requestedCategory: profile.requestedCategory,
        serviceCategoryId: resolvedServiceCategoryId,
        serviceArea: profile.serviceArea,
        businessWebsiteUrl: profile.businessWebsiteUrl,
        businessEmail: profile.businessEmail,
        email: profile.businessEmail,
        phoneNumber: profile.phoneNumber,
        country: profile.country,
        city: profile.city,
        state: profile.state,
        address: profile.address,
        postcode: profile.postcode,
        role: 'businessOwner',
        status: profile.status,
        isReported: profile.isReported ?? false,
        createdAt: businessOwner.get('createdAt'),
        updatedAt: businessOwner.get('updatedAt'),
      },
      summary: {
        totalServices: services.length,
        totalGalleryImages,
        ...reviewSummary,
      },
      services,
      gallery: galleryItems,
      viewedService,
      referral: claimedReferral
        ? {
            id: claimedReferral.id,
            slug: claimedReferral.slug,
            profileUrl: `/business-referrals/${claimedReferral.slug}`,
            referredBy: {
              id: claimedReferral.referredByUserId
                ? String(claimedReferral.referredByUserId)
                : undefined,
              name: claimedReferral.referrerName,
              avatar: claimedReferral.referrerAvatar,
            },
            rating: claimedReferral.rating,
            review: claimedReferral.review,
            claimedAt: claimedReferral.claimedAt,
          }
        : undefined,
    };
  }
}
