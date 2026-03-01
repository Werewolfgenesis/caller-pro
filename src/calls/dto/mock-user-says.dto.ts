import { IsString, MinLength } from 'class-validator';

export class MockUserSaysDto {
  @IsString()
  @MinLength(1)
  text!: string;
}
