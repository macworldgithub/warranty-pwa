import { apiClient } from './client';
import {
  Site,
  User,
  UserRole,
  AuthResponse,
  VerifyRegisterOtpDto,
  ResetPasswordDto,
  GenericAuthResponse,
} from '../types';

export interface RegisterTechnicianDto {
  workshopPin: string;
  name: string;
  email?: string;
  username?: string;
  password?: string;
  employeeId?: string;
  defaultSiteId?: string;
  authorizedSiteIds?: string[];
}

export const authApi = {
  verifyWorkshopPin: async (workshopPin: string): Promise<Site[]> => {
    const response = await apiClient.post<{ sites: Site[] }>('/auth/verify-workshop-pin', { workshopPin });
    return response.sites || [];
  },

  login: async (email: string, password?: string): Promise<AuthResponse> => {
    try {
      const response = await apiClient.post<any>('/auth/login', {
        email,
        password: password || 'default_password',
      });

      const resData = response?.data || response;
      const token =
        resData?.token ||
        resData?.accessToken ||
        resData?.access_token ||
        response?.token ||
        response?.accessToken;
      const rawUser = resData?.user || response?.user || resData;

      if (typeof token !== 'string' || !token || !rawUser?.id) {
        throw new Error('The server did not return a valid sign-in session.');
      }
      apiClient.setToken(token);

      const role: UserRole = rawUser?.role
        ? (String(rawUser.role).toUpperCase() as UserRole)
        : 'TECHNICIAN';

      return {
        user: {
          ...rawUser,
          role,
        },
        token,
        message: resData?.message || response?.message,
      };
    } catch (err: any) {
      throw err;
    }
  },

  registerTechnician: async (dto: RegisterTechnicianDto): Promise<AuthResponse> => {
    let response: any;
    try {
      response = await apiClient.post<any>('/auth/signup', {
        ...dto,
        siteId: dto.defaultSiteId,
        authorizedSiteIds: dto.authorizedSiteIds || (dto.defaultSiteId ? [dto.defaultSiteId] : []),
        role: 'TECHNICIAN',
      });
    } catch (err: any) {
      if (err.statusCode !== 404) throw err;
      try {
        response = await apiClient.post<any>('/auth/register', {
          ...dto,
          siteId: dto.defaultSiteId,
          authorizedSiteIds: dto.authorizedSiteIds || (dto.defaultSiteId ? [dto.defaultSiteId] : []),
          role: 'TECHNICIAN',
        });
      } catch (fallbackErr: any) {
        throw fallbackErr;
      }
    }

    const resData = response?.data || response;
    const token =
      resData?.token ||
      resData?.accessToken ||
      resData?.access_token ||
      response?.token ||
      response?.accessToken;
    const rawUser = resData?.user || response?.user || resData;

    if (typeof token !== 'string' || !token || !rawUser?.id) throw new Error('The server did not confirm a valid account session.');

    if (token) {
      apiClient.setToken(token);
    }

    const role: UserRole = rawUser?.role
      ? (String(rawUser.role).toUpperCase() as UserRole)
      : 'TECHNICIAN';

    return {
      user: {
        ...rawUser,
        role,
        defaultSiteId: rawUser?.defaultSiteId || dto.defaultSiteId,
        authorizedSiteIds: rawUser?.authorizedSiteIds || dto.authorizedSiteIds || (dto.defaultSiteId ? [dto.defaultSiteId] : []),
      },
      token,
      message: resData?.message || response?.message,
    };
  },

  sendRegistrationOtp: async (
    email: string,
    name?: string
  ): Promise<GenericAuthResponse> => {
    let response: any;
    try {
      response = await apiClient.post<any>('/auth/register/send-otp', {
        email,
        name,
      });
    } catch (err: any) {
      if (err.statusCode === 404) {
        response = await apiClient.post<any>('/auth/send-otp', {
          email,
          name,
          type: 'REGISTRATION',
        });
      } else {
        throw err;
      }
    }
    const resData = response?.data || response;
    return {
      success: true,
      message: resData?.message || 'Verification code sent to your email',
    };
  },

  verifyRegistrationOtp: async (
    dto: VerifyRegisterOtpDto
  ): Promise<AuthResponse> => {
    let response: any;
    const siteId = dto.defaultSiteId || (dto as any).siteId;
    try {
      response = await apiClient.post<any>('/auth/register/verify-otp', {
        ...dto,
        siteId,
        defaultSiteId: siteId,
        role: dto.role || 'TECHNICIAN',
      });
    } catch (err: any) {
      if (err.statusCode === 404) {
        response = await apiClient.post<any>('/auth/verify-otp', {
          ...dto,
          siteId,
          defaultSiteId: siteId,
          role: dto.role || 'TECHNICIAN',
        });
      } else {
        throw err;
      }
    }

    const resData = response?.data || response;
    const token =
      resData?.token ||
      resData?.accessToken ||
      resData?.access_token ||
      response?.token ||
      response?.accessToken;
    const rawUser = resData?.user || response?.user || resData;

    if (typeof token !== 'string' || !token || !rawUser?.id) throw new Error('The server did not confirm a valid account session.');

    const role: UserRole = rawUser?.role
      ? (String(rawUser.role).toUpperCase() as UserRole)
      : ((dto.role?.toUpperCase() as UserRole) || 'TECHNICIAN');

    return {
      user: {
        ...rawUser,
        role,
      },
      token,
      message: resData?.message || response?.message,
    };
  },

  sendForgotPasswordOtp: async (
    email: string
  ): Promise<GenericAuthResponse> => {
    try {
      const response = await apiClient.post<any>('/auth/forgot-password', {
        email,
      });
      const resData = response?.data || response;
      return {
        success: true,
        message: resData?.message || 'Password reset OTP sent to your email',
        devOtp: resData?.devOtp || resData?.otp,
      };
    } catch (error) {
      throw error;
    }
  },

  resetPassword: async (
    dto: ResetPasswordDto
  ): Promise<GenericAuthResponse> => {
    try {
      const response = await apiClient.post<any>('/auth/reset-password', dto);
      const resData = response?.data || response;
      return {
        success: true,
        message: resData?.message || 'Password updated successfully.',
      };
    } catch (error) {
      throw error;
    }
  },

  getMe: async (): Promise<User> => {
    const res = await apiClient.get<any>('/auth/me');
    const rawUser = res?.data || res?.user || res;
    const role: UserRole = rawUser?.role
      ? (String(rawUser.role).toUpperCase() as UserRole)
      : 'TECHNICIAN';
    return {
      ...rawUser,
      role,
    };
  },

  getUsers: async (): Promise<User[]> => {
    return apiClient.get<User[]>('/auth/users');
  },

  createUser: async (dto: {
    name: string;
    email: string;
    password?: string;
    role?: UserRole;
    siteId?: string;
    authorizedSiteIds?: string[];
  }): Promise<User> => {
    return apiClient.post<User>('/auth/users', {
      name: dto.name,
      email: dto.email,
      password: dto.password || 'Booran2026!',
      role: dto.role || 'TECHNICIAN',
      siteId: dto.siteId,
      authorizedSiteIds: dto.authorizedSiteIds,
    });
  },

  updateUser: async (
    id: string,
    dto: {
      name?: string;
      email?: string;
      role?: UserRole;
      siteId?: string;
      authorizedSiteIds?: string[];
      password?: string;
    }
  ): Promise<User> => {
    return apiClient.patch<User>(`/auth/users/${id}`, dto);
  },

  deleteUser: async (id: string): Promise<{ success: boolean; message: string }> => {
    return apiClient.delete<{ success: boolean; message: string }>(`/auth/users/${id}`);
  },
};
