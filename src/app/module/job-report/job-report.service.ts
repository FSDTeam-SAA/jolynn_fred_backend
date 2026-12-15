import { HttpException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateJobReportDto } from './dto/create-job-report.dto';
import { JobReport, JobReportDocument } from './entities/job-report.entity';
import {
  HelpWanted,
  HelpWantedDocument,
} from 'src/app/module/help-wanted/entities/help-wanted.entity';
import { IFilterParams } from 'src/app/helpers/pick';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';

import sendMailer from 'src/app/helpers/sendMailer';
import { createNotificationEmailTemplate } from 'src/app/helpers/template';
import config from 'src/app/config';
import { User, UserDocument } from '../user/entities/user.entity';
const jobReportSearchAbleFields = ['message'];

const populateFields = [
  { path: 'helpWantedId' },
  {
    path: 'userId',
    select: 'firstName lastName email username phoneNumber profilePicture',
  },
];

@Injectable()
export class JobReportService {
  constructor(
    @InjectModel(JobReport.name)
    private readonly jobReportModel: Model<JobReportDocument>,
    @InjectModel(HelpWanted.name)
    private readonly helpWantedModel: Model<HelpWantedDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async createJobReport(
    userId: string,
    createJobReportDto: CreateJobReportDto,
  ) {
    const post = await this.helpWantedModel.findById(
      createJobReportDto.helpWantedId,
    );
    if (!post) {
      throw new HttpException('Job post not found', 404);
    }

    const jobReport = await this.jobReportModel.create({
      ...createJobReportDto,
      userId,
    });

    await this.helpWantedModel.findByIdAndUpdate(post._id, {
      $set: { isReported: true },
    });
    if (post.userId) {
      await this.userModel.findByIdAndUpdate(post.userId, {
        $inc: { reportCount: 1 },
      });
    }

    if (config.email.admin) {
      sendMailer(
        config.email.admin,
        'New Job Post Report Submitted',
        createNotificationEmailTemplate({
          heading: 'New Job Post Report',
          subheading: 'A job post has been reported.',
          introText:
            'A job post on the platform has been reported and needs your review.',
          details: [
            { label: 'Reported Post By', value: post.username },
            { label: 'Post Email', value: post.email },
            { label: 'Message', value: createJobReportDto.message },
          ],
        }),
      ).catch((err) =>
        console.error('Failed to send admin job report email:', err),
      );
    }

    // if (post.email) {
    //   sendMailer(
    //     post.email,
    //     'Your Job Post Has Been Reported',
    //     createNotificationEmailTemplate({
    //       heading: 'Your Post Was Reported',
    //       greetingName: post.username,
    //       introText:
    //         'Your job post has been reported by another user. Please review the details below.',
    //       details: [{ label: 'Message', value: createJobReportDto.message }],
    //       noteTitle: 'What happens next?',
    //       noteText: 'Our team will review this report shortly.',
    //     }),
    //   ).catch((err) =>
    //     console.error('Failed to send reported user email:', err),
    //   );
    // }

    return jobReport;
  }
  async getAllJobReport(params: IFilterParams, options: IOptions) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereConditions = buildWhereConditions(
      params,
      jobReportSearchAbleFields,
    );

    const total = await this.jobReportModel.countDocuments(whereConditions);
    const jobReports = await this.jobReportModel
      .find(whereConditions)
      .populate(populateFields)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder } as any);

    return {
      meta: {
        page,
        limit,
        total,
      },
      data: jobReports,
    };
  }

  async getMyJobReport(
    userId: string,
    params: IFilterParams,
    options: IOptions,
  ) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereConditions = {
      ...buildWhereConditions(params, jobReportSearchAbleFields),
      userId,
    };

    const total = await this.jobReportModel.countDocuments(whereConditions);
    const jobReports = await this.jobReportModel
      .find(whereConditions)
      .populate(populateFields)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder } as any);

    return {
      meta: {
        page,
        limit,
        total,
      },
      data: jobReports,
    };
  }

  async getSingleJobReport(id: string) {
    const jobReport = await this.jobReportModel
      .findByIdAndUpdate(
        id,
        { $set: { isRead: true } },
        { new: true, runValidators: true },
      )
      .populate(populateFields);
    if (!jobReport) {
      throw new HttpException('Job report not found', 404);
    }
    return jobReport;
  }

  async deleteJobReport(
    id: string,
    requesterId: string,
    requesterRole: string,
  ) {
    const jobReport = await this.jobReportModel.findById(id);
    if (!jobReport) {
      throw new HttpException('Job report not found', 404);
    }

    const isOwner = jobReport.userId.toString() === requesterId;
    const isAdmin = requesterRole === 'admin';

    if (!isOwner && !isAdmin) {
      throw new HttpException('You are not allowed to delete this report', 403);
    }

    const post = isAdmin
      ? await this.helpWantedModel.findById(jobReport.helpWantedId)
      : null;

    const result = await this.jobReportModel.findByIdAndDelete(id);

    if (isAdmin && post?.email) {
      try {
        await sendMailer(
          post.email,
          'Your Job Report Has Been Reviewed',
          createNotificationEmailTemplate({
            heading: 'Job Report Reviewed',
            subheading:
              'A report related to your job post was reviewed by admin.',
            greetingName: post.username || 'there',
            introText:
              'Our admin team reviewed a report related to your job post and removed the report from the system.',
            details: [
              { label: 'Category', value: post.category },
              { label: 'Budget Range', value: post.budgetRange },
              { label: 'Post Message', value: post.message },
              { label: 'Report Message', value: jobReport.message },
            ],
            noteTitle: 'Need help?',
            noteText:
              'Please contact support if you have questions about this review.',
          }),
        );
      } catch (error) {
        console.error('Failed to send deleted job report email:', error);
      }
    }

    return result;
  }
}
