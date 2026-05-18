package application.users;

public record NewUserCommand(String username, String email, String password) {
}
