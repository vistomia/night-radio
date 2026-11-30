#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>
#include <signal.h>

void trata_sigchld(int sig) {
while (waitpid(-1, NULL, WNOHANG) > 0);
}

int main() {
char linha[1024];
char *args[100];

signal(SIGCHLD, trata_sigchld);

while (1) {
    printf("minish> ");
    if (fgets(linha, sizeof(linha), stdin) == NULL) break;
    
    linha[strcspn(linha, "\n")] = 0;
    if (strlen(linha) == 0) continue;

    int bg = 0;
    int i = 0;
    
    args[i] = strtok(linha, " ");
    while (args[i] != NULL) {
        i++;
        args[i] = strtok(NULL, " ");
    }

    if (i > 0 && strcmp(args[i-1], "&") == 0) {
        bg = 1;
        args[i-1] = NULL;
    }

    if (strcmp(args[0], "exit") == 0) {
        break;
    }

    if (strcmp(args[0], "cd") == 0) {
        if (args[1] != NULL) chdir(args[1]);
        continue;
    }

    pid_t pid = fork();
    
    if (pid == 0) {
        execvp(args[0], args);
        perror("execvp");
        _exit(127);
    } else if (!bg) {
        waitpid(pid, NULL, 0);
    }
}

return 0;

}