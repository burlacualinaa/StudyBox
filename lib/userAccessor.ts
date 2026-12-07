
import {
  UserRepository,
  UserData,
} from "./repositories/UserRepository";
import { UserService } from "./services/UserService";
import { memoryCache } from "./cache/MemoryCache";
import { logger } from "./logger";

const userRepository = new UserRepository();

// Dependency Injection:
// transmitem repository-ul, cache-ul in memorie si logger-ul catre service
const userService = new UserService(userRepository, memoryCache, logger);

export async function getAllUsers() {
  return userService.getAllUsers();
}

export async function getUserById(id: number) {
  return userService.getUserById(id);
}

export async function addUser(data: UserData) {
  return userService.addUser(data);
}

export async function updateUser(
  id: number,
  data: UserData
) {
  return userService.updateUser(id, data);
}
export async function deleteUser(id: number) {
  return userService.deleteUser(id);
}
