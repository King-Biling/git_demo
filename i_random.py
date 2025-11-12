import random

# GitHub Copilot
# 随便写一点：生成几句随机中文短句并打印
# 保存为一个新文件（例如: untitled_random_text.py）


SUBJECTS = ["我", "你", "他", "她", "我们", "风", "时间", "城市", "阳光"]
VERBS = ["走过", "看见", "想起", "遇到", "听到", "留下", "等待", "追逐"]
OBJECTS = ["一条小路", "旧照片", "一句话", "一杯茶", "那天的雨", "一盏灯", "远方", "回忆"]
ADVERBS = ["悄悄地", "匆匆地", "静静地", "偶然地", "慢慢地", "突然地"]
ENDINGS = ["。", "，却无言。", "，只留下微笑。", "；世界继续。", "——然后消失。"]

def generate_sentence():
    s = random.choice(SUBJECTS)
    v = random.choice(VERBS)
    o = random.choice(OBJECTS)
    a = random.choice(ADVERBS)
    e = random.choice(ENDINGS)
    # 简单组合，偶尔加入修饰
    if random.random() < 0.3:
        modifier = "在心里"
        return f"{s}{a}{v}{o}{modifier}{e}"
    return f"{s}{a}{v}{o}{e}"

def generate_paragraph(sentences=5):
    return "".join(generate_sentence() for _ in range(sentences))

if __name__ == "__main__":
    # 输出三到七句随机短句
    count = random.randint(3, 7)
    print(generate_paragraph(count))