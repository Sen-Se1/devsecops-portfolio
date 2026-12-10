exports.handler = async (event) => {
    const name = event.name || "DevSecOps";

    return {
        statusCode: 200,
        body: JSON.stringify({
            message: `Hello ${name}!`,
            service: "Floci Lambda",
            status: "success"
        })
    };
};
