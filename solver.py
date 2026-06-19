import sys
import json
from sympy import *

def solve_math(expression, operation):
    x = symbols('x')
    
    try:
        if operation == "solve":
            if "=" in expression:
                left, right = expression.split("=")
                expr = sympify(left.strip()) - sympify(right.strip())
            else:
                expr = sympify(expression)
            solution = solve(expr, x)
            return {"result": str(solution)}
        
        elif operation == "simplify":
            expr = sympify(expression)
            result = simplify(expr)
            return {"result": str(result)}
        
        elif operation == "factor":
            expr = sympify(expression)
            result = factor(expr)
            return {"result": str(result)}
        
        elif operation == "expand":
            expr = sympify(expression)
            result = expand(expr)
            return {"result": str(result)}
        
        elif operation == "discriminant":
            a, b, c = map(float, expression.split(","))
            D = b**2 - 4*a*c
            return {"result": str(D)}
        
        else:
            return {"error": "Неизвестная операция: " + operation}
    
    except Exception as e:
        return {"error": str(e)}

if __name__ == "__main__":
    data = json.loads(sys.stdin.read())
    result = solve_math(data["expression"], data["operation"])
    print(json.dumps(result, ensure_ascii=False))