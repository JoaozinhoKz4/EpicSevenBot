// Corpos das rotas de conta (/api/auth). Tamanho mínimo da senha e afins ficam no AuthService.
import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";

const text = { message: "Preencha os campos com texto." };

export class CredentialsDto {
  @IsOptional() @IsString(text) name?: string;
  @IsOptional() @IsString(text) password?: string;
}

export class TokenDto {
  @IsOptional() @IsString(text) token?: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsOptional() @IsString(text) password?: string;
}

export class RecoverStartDto {
  @IsOptional() @IsString(text) name?: string;
}

export class RecoverAnswerDto {
  @IsOptional() @IsString(text) id?: string;
  /** Respostas do quiz: conferidas no domain (recovery.ts). */
  @IsOptional() answers?: unknown;
}

export class RecoverEmailDto {
  @IsOptional() @IsString(text) login?: string;
}

export class PasswordDto {
  @IsOptional() @IsString(text) password?: string;
}

export class SetEmailDto extends PasswordDto {
  @IsOptional() @IsString(text) email?: string;
}

export class ChangePasswordDto extends PasswordDto {
  @IsOptional() @IsString(text) current?: string;
}

export class UpdateUserDto {
  @IsOptional() @IsIn(["user", "admin"], { message: "Papel inválido." }) role?: "user" | "admin";
  @IsOptional() @IsBoolean({ message: "disabled: use true ou false." }) disabled?: boolean;
}
