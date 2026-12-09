import { Type } from "class-transformer";
import {
  IsBoolean,
  IsDate,
  IsDefined,
  IsEnum,
  IsNotEmpty,
  IsOptional,
} from "class-validator";

import { type Analysis } from "../analyses/analysis.entity";
import { IntegrationProvider } from "../organizations/integrations/Integrations";
import { TeamMember } from "../organizations/organization.entity";

export class Project {
  @IsNotEmpty()
  id!: string;

  @IsNotEmpty()
  name!: string;

  @IsNotEmpty()
  description!: string;

  @IsNotEmpty()
  integration_id!: string;

  @IsDefined()
  @IsEnum(IntegrationProvider)
  type!: IntegrationProvider;

  @IsNotEmpty()
  url!: string;

  @IsOptional()
  @Type(() => Array<Analysis>)
  analyses?: Analysis[];

  @IsNotEmpty()
  upload_id!: string;

  @IsDate()
  @Type(() => Date)
  added_on!: Date;

  @IsOptional()
  @Type(() => TeamMember)
  added_by?: TeamMember;

  @IsNotEmpty()
  organization_id!: string;

  /** Days a version must have been published before an update is eligible; null uses the organization's */
  @IsOptional()
  minimum_release_age_days?: number | null;

  /** Whether AI scans of this project may run on hosted endpoints */
  @IsOptional()
  allow_hosted_ai_scans?: boolean;
}

export class Repository {
  @IsNotEmpty()
  id!: string;

  @IsNotEmpty()
  url!: string;

  @IsNotEmpty()
  default_branch!: string;

  @IsNotEmpty()
  visibility!: string;

  @IsNotEmpty()
  fully_qualified_name!: string;

  @IsNotEmpty()
  description!: string;

  @IsDate()
  @Type(() => Date)
  created_at!: Date;

  @IsBoolean()
  imported_already!: boolean;

  @IsNotEmpty()
  integration_id!: string;

  /** Only present for repositories listed by the "Popular on GitHub" source. */
  @IsOptional()
  stargazers_count?: number;

  @IsOptional()
  language?: string;
}
