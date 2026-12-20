import { request } from "./client";

export const authApi = {
  async syncProfile(userData) {
    return request("/auth/sync-profile/", {
      method: "POST",
      body: JSON.stringify(userData),
    });
  },

  async getProfile() {
    return request("/auth/profile/", {
      method: "GET",
    });
  },

  async updateProfile(profileData) {
    return request("/auth/profile/", {
      method: "PUT",
      body: JSON.stringify(profileData),
    });
  },

  async logout() {
    return request("/auth/logout/", {
      method: "POST",
    }).catch(() => ({}));
  },

  async checkUsername(username) {
    return request(`/auth/check-username/?username=${encodeURIComponent(username)}`, {
      method: "GET",
    });
  },

  async getAdminUsers() {
    return request("/auth/admin/users/", { method: "GET" });
  },

  async adminUpdateRole(userId, role) {
    return request("/auth/admin/update-role/", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, role }),
    });
  },

  async adminDeleteUser(userId) {
    return request("/auth/admin/delete-user/", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    });
  },
};
