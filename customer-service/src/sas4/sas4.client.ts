import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as CryptoJS from 'crypto-js';

@Injectable()
export class Sas4Client {
  private readonly log = new Logger(Sas4Client.name);
  private readonly http: AxiosInstance;
  private readonly aesKey: string;
  private adminToken?: string;

  constructor(private readonly config: ConfigService) {
    this.http = axios.create({
      baseURL: this.config.get<string>('SAS4_BASE_URL'),
      timeout: 20000,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    });
    this.aesKey = this.config.get<string>('SAS4_AES_KEY') || '';
  }

  encrypt(obj: unknown): string {
    if (!this.aesKey) throw new Error('SAS4_AES_KEY is required for legacy integration');
    return CryptoJS.AES.encrypt(JSON.stringify(obj), this.aesKey).toString();
  }

  async post<T = any>(path: string, body: unknown, token?: string): Promise<T> {
    const res = await this.http.post(
      path,
      { payload: this.encrypt(body) },
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    return res.data as T;
  }

  async get<T = any>(path: string, token?: string): Promise<T> {
    const res = await this.http.get(path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return res.data as T;
  }

  async put<T = any>(path: string, body: unknown, token?: string): Promise<T> {
    const res = await this.http.put(
      path,
      { payload: this.encrypt(body) },
      { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    );
    return res.data as T;
  }

  /** Customer portal login — password check for the app. */
  async userPortalLogin(username: string, password: string) {
    return this.post('/user/api/index.php/api/auth/login', { username, password });
  }

  async adminLogin() {
    const user = this.config.get<string>('SAS4_ADMIN_USER');
    const password = this.config.get<string>('SAS4_ADMIN_PASSWORD');
    if (!user || !password) {
      throw new Error('SAS4_ADMIN_USER / SAS4_ADMIN_PASSWORD missing');
    }
    const data = await this.post<{ status: number; token?: string }>(
      '/admin/api/index.php/api/login',
      { username: user, password },
    );
    if (!data?.token) {
      this.log.error('SAS4 admin login failed');
      throw new Error('SAS4 admin login failed');
    }
    this.adminToken = data.token;
    return data.token;
  }

  async withAdmin<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const token = this.adminToken ?? (await this.adminLogin());
    try {
      return await fn(token);
    } catch {
      const fresh = await this.adminLogin();
      return fn(fresh);
    }
  }

  getUser(id: number) {
    return this.withAdmin((t) => this.get(`/admin/api/index.php/api/user/${id}`, t));
  }

  listUsers() {
    return this.withAdmin((t) => this.post('/admin/api/index.php/api/index/user', {}, t));
  }

  listUsersPage(page = 1, perPage = 50) {
    return this.withAdmin((t) =>
      this.post('/admin/api/index.php/api/index/user', { page, per_page: perPage }, t),
    );
  }

  listProfiles() {
    return this.withAdmin((t) => this.post('/admin/api/index.php/api/index/profile', {}, t));
  }

  updateUser(id: number, body: Record<string, unknown>) {
    return this.withAdmin((t) => this.put(`/admin/api/index.php/api/user/${id}`, body, t));
  }

  onlineUsers() {
    return this.withAdmin((t) => this.post('/admin/api/index.php/api/index/online', {}, t));
  }

  async delete(path: string, body: unknown = {}, token?: string) {
    const res = await this.http.delete(path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      data: { payload: this.encrypt(body) },
    });
    return res.data;
  }

  createUser(body: Record<string, unknown>) {
    return this.withAdmin((t) => this.post('/admin/api/index.php/api/user', body, t));
  }

  deleteUser(id: number) {
    return this.withAdmin((t) => this.delete(`/admin/api/index.php/api/user/${id}`, {}, t));
  }
}
