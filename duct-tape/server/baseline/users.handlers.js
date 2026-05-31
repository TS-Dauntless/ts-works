'use strict';

/**
 * User management handlers.
 * GET /users/me — get own profile
 * PATCH /users/me — update own profile
 * GET /users/:id — admin: get any user
 */

/**
 * GET /users/me
 * Returns the authenticated user's full profile.
 */
exports.me = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT u.id, u.email, u.username, u.status, u.origin_website, u.email_verified_at, u.created_at,
            up.display_name, up.avatar_url, up.bio, up.timezone, up.locale
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id AND up.deleted_at IS NULL
     WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [ctx.user.id]
  );

  if (result.rows.length === 0) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  const row = result.rows[0];

  // Fetch roles
  const rolesResult = await ctx.db.query(
    `SELECT r.name FROM roles r
     JOIN user_roles ur ON ur.role_id = r.id AND ur.deleted_at IS NULL
     WHERE ur.user_id = $1 AND r.deleted_at IS NULL`,
    [ctx.user.id]
  );

  return {
    user: {
      id: row.id,
      email: row.email,
      username: row.username,
      status: row.status,
      originWebsite: row.origin_website,
      emailVerifiedAt: row.email_verified_at,
      createdAt: row.created_at,
      profile: {
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        bio: row.bio,
        timezone: row.timezone,
        locale: row.locale,
      },
      roles: rolesResult.rows.map(r => r.name),
    },
  };
};

/**
 * PATCH /users/me
 * Updates the authenticated user's profile fields.
 */
exports.updateMe = async (ctx) => {
  const { displayName, bio, timezone, locale } = ctx.body;

  // Build dynamic update
  const sets = [];
  const values = [];
  let idx = 1;

  if (displayName !== undefined) { sets.push(`display_name = $${idx++}`); values.push(displayName); }
  if (bio !== undefined) { sets.push(`bio = $${idx++}`); values.push(bio); }
  if (timezone !== undefined) { sets.push(`timezone = $${idx++}`); values.push(timezone); }
  if (locale !== undefined) { sets.push(`locale = $${idx++}`); values.push(locale); }

  if (sets.length === 0) {
    const err = new Error('No fields to update');
    err.statusCode = 400;
    throw err;
  }

  sets.push(`updated_at = NOW()`);
  values.push(ctx.user.id);

  const result = await ctx.db.query(
    `UPDATE user_profiles SET ${sets.join(', ')} WHERE user_id = $${idx} AND deleted_at IS NULL
     RETURNING display_name, avatar_url, bio, timezone, locale`,
    values
  );

  if (result.rows.length === 0) {
    // Profile row might not exist (edge case) — create it
    values.pop(); // remove user_id from end
    const insertValues = [ctx.user.id, displayName || null, bio || null, timezone || 'UTC', locale || 'en'];
    const insertResult = await ctx.db.query(
      `INSERT INTO user_profiles (user_id, display_name, bio, timezone, locale, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       RETURNING display_name, avatar_url, bio, timezone, locale`,
      insertValues
    );
    return { profile: formatProfile(insertResult.rows[0]) };
  }

  ctx.log.info('Profile updated', { userId: ctx.user.id });
  return { profile: formatProfile(result.rows[0]) };
};

/**
 * GET /users/:id
 * Admin-only: get any user by ID.
 */
exports.getUser = async (ctx) => {
  const { id } = ctx.params;

  const result = await ctx.db.query(
    `SELECT u.id, u.email, u.username, u.status, u.origin_website, u.email_verified_at, u.created_at, u.updated_at,
            up.display_name, up.avatar_url, up.bio, up.timezone, up.locale
     FROM users u
     LEFT JOIN user_profiles up ON up.user_id = u.id AND up.deleted_at IS NULL
     WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [id]
  );

  if (result.rows.length === 0) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  const row = result.rows[0];

  const rolesResult = await ctx.db.query(
    `SELECT r.name FROM roles r
     JOIN user_roles ur ON ur.role_id = r.id AND ur.deleted_at IS NULL
     WHERE ur.user_id = $1 AND r.deleted_at IS NULL`,
    [id]
  );

  return {
    user: {
      id: row.id,
      email: row.email,
      username: row.username,
      status: row.status,
      originWebsite: row.origin_website,
      emailVerifiedAt: row.email_verified_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      profile: {
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        bio: row.bio,
        timezone: row.timezone,
        locale: row.locale,
      },
      roles: rolesResult.rows.map(r => r.name),
    },
  };
};

function formatProfile(row) {
  return {
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    bio: row.bio,
    timezone: row.timezone,
    locale: row.locale,
  };
}
