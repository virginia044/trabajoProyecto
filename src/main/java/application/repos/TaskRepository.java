package application.repos;

import org.springframework.data.jpa.repository.JpaRepository;

import application.model.Task;
import application.users.User;

import java.util.List;

public interface TaskRepository extends JpaRepository<Task, Long> {

    List<Task> findByAuthor(User author);

}
