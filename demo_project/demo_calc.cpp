#include <iomanip>
#include <iostream>
#include <vector>

struct Summary {
    int total;
    double average;
    int highest;
    int atOrAboveTarget;
};

Summary summarizeScores(const std::vector<int>& scores, int targetScore) {
    Summary summary{0, 0.0, scores.front(), 0};

    for (int score : scores) {
        summary.total += score;
        if (score > summary.highest) {
            summary.highest = score;
        }
        if (score >= targetScore) {
            summary.atOrAboveTarget++;
        }
    }

    summary.average = static_cast<double>(summary.total) / scores.size();
    return summary;
}

int main() {
    std::vector<int> scores{78, 92, 85, 88, 95};
    int targetScore = 85;
    Summary summary = summarizeScores(scores, targetScore);

    std::cout << "C++ score summary\n";
    std::cout << "Scores: ";
    for (std::size_t i = 0; i < scores.size(); i++) {
        std::cout << scores[i];
        if (i + 1 < scores.size()) {
            std::cout << ", ";
        }
    }
    std::cout << "\n";
    std::cout << "Total: " << summary.total << "\n";
    std::cout << "Average: " << std::fixed << std::setprecision(2) << summary.average << "\n";
    std::cout << "Highest: " << summary.highest << "\n";
    std::cout << "At or above " << targetScore << ": " << summary.atOrAboveTarget << "\n";

    return 0;
}
