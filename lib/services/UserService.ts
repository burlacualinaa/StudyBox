import {
  IUserRepository,
  UserData,
  UserWithQuizzes,
} from "../repositories/UserRepository";
import { ICacheService, memoryCache } from "../cache/MemoryCache";
import { ILogger, logger as defaultLogger } from "../logger";

export type CachedUser = Omit<UserWithQuizzes, "passwordHash">;

const USERS_ALL_CACHE_KEY = "users_all";

export class UserService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly cache: ICacheService = memoryCache,
    private readonly logger: ILogger = defaultLogger
  ) {}

  private getUserCacheKey(id: number): string {
    return `user_${id}`;
  }

  private sanitizeUser(user: UserWithQuizzes): CachedUser {
    const safeUser = { ...user } as Partial<UserWithQuizzes>;
    delete safeUser.passwordHash;
    return safeUser as CachedUser;
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  async getAllUsers(): Promise<CachedUser[]> {
    try {
      const cachedUsers = this.cache.get<CachedUser[]>(USERS_ALL_CACHE_KEY);
      if (cachedUsers !== null) {
        this.logger.info(
          {
            operation: "getAllUsers",
            cacheKey: USERS_ALL_CACHE_KEY,
            cacheStatus: "HIT",
            count: cachedUsers.length,
          },
          "Cache HIT pentru lista de utilizatori"
        );
        return cachedUsers;
      }

      this.logger.info(
        {
          operation: "getAllUsers",
          cacheKey: USERS_ALL_CACHE_KEY,
          cacheStatus: "MISS",
        },
        "Cache MISS pentru lista de utilizatori"
      );

      const users = await this.userRepository.getAll();
      const safeUsers = users.map((user) => this.sanitizeUser(user));

      this.cache.set(USERS_ALL_CACHE_KEY, safeUsers);

      this.logger.info(
        {
          operation: "getAllUsers",
          cacheKey: USERS_ALL_CACHE_KEY,
          count: safeUsers.length,
        },
        "Lista de utilizatori preluata din repository si salvata in cache"
      );

      return safeUsers;
    } catch (error) {
      this.logger.error(
        {
          operation: "getAllUsers",
          cacheKey: USERS_ALL_CACHE_KEY,
          errorMessage: this.formatError(error),
        },
        "Eroare la obtinerea listei de utilizatori"
      );
      throw error;
    }
  }

  async getUserById(id: number): Promise<CachedUser | null> {
    if (!Number.isInteger(id) || id <= 0) {
      this.logger.warn(
        { operation: "getUserById", userId: id },
        "ID utilizator invalid la citire"
      );
      throw new Error("ID invalid");
    }

    const cacheKey = this.getUserCacheKey(id);

    try {
      const cachedUser = this.cache.get<CachedUser>(cacheKey);
      if (cachedUser !== null) {
        this.logger.info(
          {
            operation: "getUserById",
            userId: id,
            cacheKey,
            cacheStatus: "HIT",
          },
          "Cache HIT pentru utilizator"
        );
        return cachedUser;
      }

      this.logger.info(
        {
          operation: "getUserById",
          userId: id,
          cacheKey,
          cacheStatus: "MISS",
        },
        "Cache MISS pentru utilizator"
      );

      const user = await this.userRepository.getById(id);
      if (!user) {
        this.logger.warn(
          { operation: "getUserById", userId: id },
          "Utilizatorul nu exista sau a fost sters logic"
        );
        return null;
      }

      const safeUser = this.sanitizeUser(user);
      this.cache.set(cacheKey, safeUser);

      this.logger.info(
        {
          operation: "getUserById",
          userId: id,
          cacheKey,
        },
        "Utilizator preluat din repository si salvat in cache"
      );

      return safeUser;
    } catch (error) {
      this.logger.error(
        {
          operation: "getUserById",
          userId: id,
          cacheKey,
          errorMessage: this.formatError(error),
        },
        "Eroare la obtinerea utilizatorului"
      );
      throw error;
    }
  }

  async addUser(data: UserData) {
    if (!data.name.trim() || !data.email.trim()) {
      this.logger.warn(
        { operation: "addUser" },
        "Date invalide la adaugarea utilizatorului: nume sau email lipsa"
      );
      throw new Error("Numele si emailul sunt obligatorii");
    }

    try {
      const createdUser = await this.userRepository.create(data);
      this.cache.remove(USERS_ALL_CACHE_KEY);

      this.logger.info(
        {
          operation: "addUser",
          userId: createdUser.id,
          invalidatedKeys: [USERS_ALL_CACHE_KEY],
        },
        "Utilizator adaugat si cache-ul listei invalidat"
      );

      return createdUser;
    } catch (error) {
      this.logger.error(
        {
          operation: "addUser",
          errorMessage: this.formatError(error),
        },
        "Eroare la adaugarea utilizatorului"
      );
      throw error;
    }
  }

  async updateUser(id: number, data: UserData) {
    if (!Number.isInteger(id) || id <= 0) {
      this.logger.warn(
        { operation: "updateUser", userId: id },
        "ID utilizator invalid la actualizare"
      );
      throw new Error("ID invalid");
    }

    const userCacheKey = this.getUserCacheKey(id);

    try {
      const updatedUser = await this.userRepository.update(id, data);
      this.cache.remove(userCacheKey);
      this.cache.remove(USERS_ALL_CACHE_KEY);

      this.logger.info(
        {
          operation: "updateUser",
          userId: id,
          invalidatedKeys: [userCacheKey, USERS_ALL_CACHE_KEY],
        },
        "Utilizator actualizat si cache invalidat"
      );

      return updatedUser;
    } catch (error) {
      this.logger.error(
        {
          operation: "updateUser",
          userId: id,
          errorMessage: this.formatError(error),
        },
        "Eroare la actualizarea utilizatorului"
      );
      throw error;
    }
  }

  async deleteUser(id: number) {
    if (!Number.isInteger(id) || id <= 0) {
      this.logger.warn(
        { operation: "deleteUser", userId: id },
        "ID utilizator invalid la stergere"
      );
      throw new Error("ID invalid");
    }

    const userCacheKey = this.getUserCacheKey(id);

    try {
      const user = await this.userRepository.getById(id);
      if (!user) {
        this.logger.warn(
          { operation: "deleteUser", userId: id },
          "Utilizator inexistent sau deja sters la stergerea logica"
        );
        return null;
      }

      const deletedUser = await this.userRepository.softDelete(id);
      this.cache.remove(userCacheKey);
      this.cache.remove(USERS_ALL_CACHE_KEY);

      this.logger.info(
        {
          operation: "deleteUser",
          userId: id,
          invalidatedKeys: [userCacheKey, USERS_ALL_CACHE_KEY],
        },
        "Utilizator sters logic si cache invalidat"
      );

      return deletedUser;
    } catch (error) {
      this.logger.error(
        {
          operation: "deleteUser",
          userId: id,
          errorMessage: this.formatError(error),
        },
        "Eroare la stergerea logica a utilizatorului"
      );
      throw error;
    }
  }
}
