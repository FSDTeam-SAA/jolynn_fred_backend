import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { User, UserSchema } from 'src/app/module/user/entities/user.entity';
import {
  Report,
  ReportSchema,
} from 'src/app/module/report/entities/report.entity';
import {
  BusinessService,
  BusinessServiceSchema,
} from 'src/app/module/service/entities/service.entity';
import {
  Gallary,
  GallarySchema,
} from 'src/app/module/gallary/entities/gallary.entity';
import {
  Review,
  ReviewSchema,
} from 'src/app/module/reviews/entities/review.entity';
import { Qoute, QouteSchema } from 'src/app/module/qoute/entities/qoute.entity';
import {
  SponsorVisit,
  SponsorVisitSchema,
} from 'src/app/module/sponsor/entities/sponsor-visit.entity';
import {
  JobReport,
  JobReportSchema,
} from 'src/app/module/job-report/entities/job-report.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Report.name, schema: ReportSchema },
      { name: BusinessService.name, schema: BusinessServiceSchema },
      { name: Gallary.name, schema: GallarySchema },
      { name: Review.name, schema: ReviewSchema },
      { name: Qoute.name, schema: QouteSchema },
      { name: SponsorVisit.name, schema: SponsorVisitSchema },
      { name: JobReport.name, schema: JobReportSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
